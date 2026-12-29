// Here reads public room events through a private pipe owned by Electron.
// No HTTP listener, local credentials, or persistent Douyin session.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log"
	"os"
	"sync"
	"time"

	live "github.com/jwwsjlm/douyinLive/v2"
	pb "github.com/jwwsjlm/douyinlive-proto/generated/new_douyin"
	"google.golang.org/protobuf/proto"
)

type post struct {
	Method  string  `json:"method"`
	User    *viewer `json:"user,omitempty"`
	Content string  `json:"content,omitempty"`
	Gift    *gift   `json:"gift,omitempty"`
	GroupID uint64  `json:"groupId,omitempty,string"`
	MsgID   uint64  `json:"msgId,omitempty,string"`
}
type viewer struct {
	Name string `json:"nickname"`
	ID   uint64 `json:"id,omitempty,string"`
}
type gift struct {
	Name string `json:"name"`
}

func author(u *pb.Webcast_Data_User) *viewer {
	if u == nil {
		return nil
	}
	return &viewer{u.GetNickname(), u.GetId()}
}

// Forward only the fields consumed by RoomFeed. Preserve 64-bit IDs as strings.
func decode(method string, payload []byte) *post {
	p := &post{Method: method}
	switch method {
	case live.WebcastChatMessage:
		m := new(pb.Webcast_Im_ChatMessage)
		if proto.Unmarshal(payload, m) != nil || m.GetContent() == "" {
			return nil
		}
		p.User, p.Content = author(m.GetUser()), m.GetContent()
	case live.WebcastMemberMessage:
		m := new(pb.Webcast_Im_MemberMessage)
		if proto.Unmarshal(payload, m) != nil {
			return nil
		}
		p.User = author(m.GetUser())
	case live.WebcastGiftMessage:
		m := new(pb.Webcast_Im_GiftMessage)
		if proto.Unmarshal(payload, m) != nil {
			return nil
		}
		p.User, p.Gift = author(m.GetUser()), &gift{m.GetGift().GetName()}
		p.GroupID, p.MsgID = m.GetGroupId(), m.GetCommon().GetMsgId()
	case "WebcastLightGiftMessage":
		m := new(pb.Webcast_Im_LightGiftMessage)
		if proto.Unmarshal(payload, m) != nil {
			return nil
		}
		p.Gift, p.MsgID = &gift{m.GetGiftStruct().GetName()}, m.GetCommon().GetMsgId()
	default:
		return nil
	}
	return p
}

func send(value any) {
	if err := json.NewEncoder(os.Stdout).Encode(value); err != nil {
		os.Exit(1)
	}
}
func status(code string) {
	send(map[string]any{"event": "live_status", "status": code, "live": code == "online"})
}

func listen(room string) string {
	client, err := live.NewDouyinLive(room, log.New(io.Discard, "", 0), "")
	if err != nil {
		return "not_found"
	}
	defer client.Dispose()
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	info, err := client.CheckLiveStatus(ctx)
	cancel()
	switch info.Code {
	case live.LiveStatusNotFound:
		return "not_found"
	case live.LiveStatusOffline, live.LiveStatusNoRoom:
		return "offline"
	}
	if err != nil || info.Code != live.LiveStatusOnline {
		return "unknown"
	}

	var online sync.Once
	ready := func() { online.Do(func() { status("online") }) }
	client.SubscribeMethods([]string{live.WebcastChatMessage, live.WebcastMemberMessage, live.WebcastGiftMessage, "WebcastLightGiftMessage"}, func(m *live.LiveMessage) {
		if p := decode(m.GetMethod(), m.GetPayload()); p != nil {
			ready()
			send(p)
		}
	})
	done := make(chan error, 1)
	go func() { done <- client.Start() }()
	select {
	case <-client.Ready():
		ready()
		err = <-done
	case err = <-done:
	}
	if err == nil || errors.Is(err, live.ErrLiveNotStarted) {
		return "ended"
	}
	return "unknown"
}

func main() {
	if len(os.Args) != 2 {
		os.Exit(2)
	}
	// Closing the parent pipe also terminates an orphaned listener after a crash.
	go func() { io.Copy(io.Discard, os.Stdin); os.Exit(0) }()
	for {
		code := listen(os.Args[1])
		status(code)
		if code == "not_found" {
			return
		}
		time.Sleep(8 * time.Second)
	}
}
