from __future__ import annotations

import base64
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from services.t2i.t2i_manager import T2IAdapterFactory


class ImageProviderTests(unittest.TestCase):
    def setUp(self):
        directory = self.enterContext(tempfile.TemporaryDirectory())
        self.target = Path(directory) / "test.png"
        self.reference = Path(directory) / "reference.png"
        Image.new("RGBA", (7, 8), (3, 4, 5, 128)).save(self.reference)
        self.png = base64.b64encode(self.reference.read_bytes()).decode()
        self.post = self.enterContext(patch("requests.post"))
        self.post.return_value.status_code = 200
        self.post.return_value.json.return_value = {"data": [{"b64_json": self.png}]}

    def adapter(self, slug, **config):
        return T2IAdapterFactory.create_adapter(slug, api_key="fixture", **config)

    def test_credentials_only_for_selected_provider_and_official_origin(self):
        keys = {"xai-image": "XAI_API_KEY", "fal-image": "FAL_KEY",
                "openrouter-image": "OPENROUTER_API_KEY", "gemini-image": "GEMINI_API_KEY"}
        for slug, name in keys.items():
            with self.subTest(provider=slug), patch.dict(os.environ, {name: "test-key"}, clear=True):
                for other in keys:
                    adapter = T2IAdapterFactory.create_adapter(other)
                    self.assertEqual(adapter.api_key, "test-key" if other == slug else "")
                proxy = T2IAdapterFactory.create_adapter(slug, api_url="https://example.org/v1")
                self.assertIsNone(proxy.generate_image("test", str(self.target)))
        self.post.assert_not_called()

    def test_native_auto_generation_and_edit(self):
        adapter = self.adapter("xai-grok-imagine", api_url="https://api.grok.com/v1",
                               api_style="auto", aspect_ratio="3:2", image_size="2K", quality="medium")
        self.assertTrue(adapter.generate_image("make", str(self.target)))
        self.assertEqual(self.post.call_args.args[0], "https://api.grok.com/v1/images/generations")
        body = self.post.call_args.kwargs["json"]
        self.assertEqual(body["model"], "grok-imagine-image-2.0")
        self.assertEqual((body["aspect_ratio"], body["resolution"], body["quality"]), ("3:2", "2k", "medium"))
        self.assertNotIn("size", body)
        self.assertTrue(adapter.generate_image("edit", str(self.target), reference_image_path=str(self.reference)))
        self.assertEqual(self.post.call_args.args[0], "https://api.grok.com/v1/images/edits")
        self.assertEqual(self.post.call_args.kwargs["json"]["image"],
                         {"type": "image_url", "url": "data:image/png;base64," + self.png})

    def test_fal_and_openrouter_edits(self):
        url = "https://example.org/ref.png"
        fal = self.adapter("fal-image", image_size="1K")
        self.assertTrue(fal.generate_image("edit", str(self.target), reference_image_path=url))
        self.assertEqual(self.post.call_args.args[0], "https://fal.run/xai/grok-imagine-image/edit")
        self.assertEqual(self.post.call_args.kwargs["json"]["image_urls"], [url])
        self.assertEqual(self.post.call_args.kwargs["headers"]["Authorization"], "Key fixture")
        router = self.adapter("openrouter-image", default_model="x-ai/grok-imagine-image-quality")
        self.post.return_value.json.return_value = {"choices": [{"message": {"images": [
            {"image_url": {"url": "data:image/png;base64," + self.png}}]}}]}
        self.assertTrue(router.generate_image("edit", str(self.target), reference_image_path=url))
        body = self.post.call_args.kwargs["json"]
        self.assertEqual(body["model"], "x-ai/grok-imagine-image-2.0")
        self.assertEqual(body["messages"][0]["content"][1]["image_url"]["url"], url)

    def test_gemini_reference_edit_and_transparency(self):
        adapter = self.adapter("gemini-image", background="transparent", image_size="2K")
        part = {"type": "image", "data": self.png}
        self.post.return_value.json.return_value = {"status": "completed", "steps": [
            {"type": "model_output", "content": [{"type": "text"}, part]}]}
        result = adapter.generate_image("edit", str(self.target), reference_image_path=str(self.reference))
        self.assertEqual(Path(result).read_bytes(), self.reference.read_bytes())
        self.assertEqual(self.post.call_args.args[0], "https://generativelanguage.googleapis.com/v1beta/interactions")
        args = self.post.call_args.kwargs
        self.assertEqual(args["headers"]["x-goog-api-key"], "fixture")
        self.assertEqual(args["headers"]["Api-Revision"], "2026-05-20")
        self.assertEqual(args["json"]["input"][1]["data"], self.png)
        self.assertEqual(args["json"]["response_format"]["background"], "transparent")
        self.assertEqual(args["json"]["response_format"]["image_size"], "2K")

    def test_invalid_or_nonfinal_images_are_not_cached(self):
        gemini = self.adapter("gemini-image")
        for status, kind, data in (("failed", "model_output", self.png),
                                   ("completed", "user_input", self.png),
                                   ("completed", "model_output", "Zm9v")):
            self.post.return_value.json.return_value = {"status": status, "steps": [
                {"type": kind, "content": [{"type": "image", "data": data}]}]}
            self.assertIsNone(gemini.generate_image("test", str(self.target)))
            self.assertFalse(self.target.exists())
        self.post.return_value.json.return_value = {"data": [{"b64_json": "Zm9v"}]}
        self.assertIsNone(self.adapter("xai-image").generate_image("test", str(self.target)))
        self.assertFalse(self.target.exists())
