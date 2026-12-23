from __future__ import annotations

import base64
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from services.t2i.responses_image import ResponsesImageAdapter
from services.t2i.t2i_manager import T2IAdapterFactory


class ResponsesImageTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.target = Path(folder.name) / "result.png"
        buf = io.BytesIO()
        Image.new("RGBA", (3, 4), (2, 3, 4, 0)).save(buf, "PNG")
        self.png = buf.getvalue()
        self.item = {"type": "image_generation_call", "result": base64.b64encode(self.png).decode()}
        self.adapter = T2IAdapterFactory.create_adapter("openai-responses-image", api_key="fake")
        self.post = self.enterContext(patch("services.t2i.responses_image.requests.post"))
        self.response = self.post.return_value.__enter__.return_value
        self.response.status_code = 200

    def test_streamed_reference_image_and_multiline_completion(self):
        source = self.target.with_name("reference.png")
        source.write_bytes(self.png)
        self.response.iter_lines.return_value = [
            b": heartbeat", b"", b'data: {"type":"response.completed",',
            b'data: "response":{"output":[' + json.dumps(self.item).encode() + b']}}', b"",
        ]
        result = self.adapter.generate_image("example", str(self.target), width=1280, height=768,
                                             reference_image_path=str(source), background="transparent")
        self.assertEqual(Path(result).read_bytes(), self.png)
        self.assertEqual(self.post.call_args.args[0], "https://api.novamailio.com/v1/responses")
        payload = self.post.call_args.kwargs["json"]
        self.assertTrue(payload["stream"])
        self.assertFalse(payload["store"])
        self.assertEqual(payload["tool_choice"], {"type": "image_generation"})
        self.assertEqual(payload["tools"][0]["size"], "1280x768")
        self.assertEqual(payload["input"][0]["content"][1]["image_url"], "data:image/png;base64," + self.item["result"])

    def test_rejects_error_after_result_and_invalid_outputs_without_retry(self):
        done = {"type": "response.output_item.done", "item": self.item}
        for events in ([done, {"type": "response.failed"}],
                       [{"type": "response.completed", "response": {"output": []}}],
                       [{"type": "response.image_generation_call.partial_image", "item": self.item}],
                       [{**done, "item": {**self.item, "result": "Zm9v"}}]):
            self.response.iter_lines.return_value = [line for e in events for line in (b"data: " + json.dumps(e).encode(), b"")]
            self.assertIsNone(self.adapter.generate_image("example", str(self.target)))
            self.assertFalse(self.target.exists())
        self.assertEqual(self.post.call_count, 4)

    def test_dedicated_key_is_scoped_to_https_vendor(self):
        with patch.dict(os.environ, {"NOVAMAILIO_API_KEY": "fixture"}, clear=True):
            self.assertEqual(ResponsesImageAdapter().api_key, "fixture")
            for url in ("https://api.novamailio.com.example", "http://api.novamailio.com", "https://api.novamailio.com:8080"):
                self.assertFalse(ResponsesImageAdapter(api_url=url).api_key)
