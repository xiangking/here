import AppKit
import ApplicationServices

// A narrowly scoped adapter for the macOS version of 抖音直播伴侣.
// No application name, UI selector, click coordinates or script comes from the caller.
func result(_ status: String, _ extra: [String: Any] = [:]) -> Never {
    var value = extra
    value["status"] = status
    FileHandle.standardOutput.write(try! JSONSerialization.data(withJSONObject: value))
    exit(0)
}

func attribute(_ node: AXUIElement, _ key: String) -> CFTypeRef? {
    var value: CFTypeRef?
    guard AXUIElementCopyAttributeValue(node, key as CFString, &value) == .success else { return nil }
    return value
}

func label(_ node: AXUIElement) -> String {
    for key in ["AXTitle", "AXDescription", "AXValue"] {
        if let s = attribute(node, key) as? String, !s.isEmpty { return s }
    }
    return ""
}

func children(_ node: AXUIElement) -> [AXUIElement] {
    attribute(node, "AXChildren") as? [AXUIElement] ?? []
}

func matching(_ root: AXUIElement, _ predicate: (String, String) -> Bool) -> AXUIElement? {
    var pending = [root]
    for _ in 0..<1000 {
        guard let item = pending.popLast() else { break }
        let role = attribute(item, "AXRole") as? String ?? ""
        if predicate(role, role == "AXButton" ? buttonLabel(item) : label(item)) { return item }
        if role != "AXStaticText" && role != "AXTextField" {
            pending.append(contentsOf: children(item).reversed())
        }
    }
    return nil
}

func buttonLabel(_ button: AXUIElement) -> String {
    let name = label(button)
    return name.isEmpty ? children(button).map(label).joined(separator: " ") : name
}

func duration(_ value: String) -> Int? {
    let pattern = #"^([0-9]{2,3}):([0-5][0-9]):([0-5][0-9])\s*关播$"#
    guard value.range(of: pattern, options: .regularExpression) != nil else { return nil }
    return value.dropLast(2).trimmingCharacters(in: .whitespaces)
        .split(separator: ":").reduce(0) { $0 * 60 + (Int($1) ?? 0) }
}

func press(_ button: AXUIElement) {
    guard attribute(button, "AXEnabled") as? Bool == true,
          AXUIElementPerformAction(button, kAXPressAction as CFString) == .success else { result("unverified") }
}

func waitFor(_ seconds: Double, _ check: () -> Bool) -> Bool {
    let deadline = ProcessInfo.processInfo.systemUptime + seconds
    repeat {
        if check() { return true }
        Thread.sleep(forTimeInterval: 0.2)
    } while ProcessInfo.processInfo.systemUptime < deadline
    return false
}

func run() {
    guard AXIsProcessTrusted() else { result("permission") }
    let apps = NSRunningApplication.runningApplications(withBundleIdentifier: "com.bytedance.webcastmate.mac")
    guard apps.count == 1, let mate = apps.first else { result("missing") }
    let root = AXUIElementCreateApplication(mate.processIdentifier)
    AXUIElementSetMessagingTimeout(root, 1)
    // Chromium populates the web accessibility tree on demand.
    AXUIElementSetAttributeValue(root, "AXManualAccessibility" as CFString, kCFBooleanTrue)
    func window() -> AXUIElement? {
        let windows = (attribute(root, "AXWindows") as? [AXUIElement] ?? []).filter { label($0) == "抖音直播伴侣" }
        return windows.count == 1 ? windows[0] : nil
    }
    func ended(_ w: AXUIElement) -> Bool {
        matching(w) { role, text in
            (role == "AXHeading" && text == "直播已结束") || (role == "AXButton" && text == "开始直播")
        } != nil
    }
    var stop: AXUIElement?, account = ""
    guard waitFor(2, {
        guard let w = window() else { return false }
        if let button = matching(w, { $0 == "AXButton" && duration($1) != nil }) {
            stop = button
            if let menu = matching(w, { ["AXPopUpButton", "AXButton", "AXMenuButton"].contains($0) && $1 == "用户菜单" }),
               let name = matching(menu, { $0 == "AXStaticText" && !$1.isEmpty }) {
                account = label(name)
            }
            return !account.isEmpty
        }
        if ended(w) { result("idle") }
        return false
    }), let button = stop, let elapsed = duration(buttonLabel(button)), !account.isEmpty else { result("unknown") }
    let started = Int(Date().timeIntervalSince1970) - elapsed
    let args = CommandLine.arguments
    if args.count == 2 && args[1] == "inspect" {
        result("live", ["pid": mate.processIdentifier, "started": started, "account": account, "elapsed": elapsed])
    }
    guard args.count == 5, args[1] == "end", args[2] == String(mate.processIdentifier),
          let expected = Int(args[3]), abs(Double(expected) - Double(started)) <= 3,
          args[4] == account else { result("changed") }
    press(button)
    var confirm: AXUIElement?
    guard waitFor(4, {
        guard let w = window(), matching(w, { $0 == "AXStaticText" && $1.hasPrefix("确认要结束当前直播吗") }) != nil else { return false }
        confirm = matching(w, { $0 == "AXButton" && $1 == "关闭直播" })
        return confirm != nil
    }), let confirmButton = confirm else { result("unverified") }
    press(confirmButton)
    guard waitFor(8, { window().map(ended) ?? false }) else { result("unverified") }
    result("ended")
}
run()
