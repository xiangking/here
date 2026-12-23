from pathlib import Path
from typing import Optional

from infrastructure.paths import get_app_paths
from services.t2i.protocols import T2IAdapter
from services.t2i.responses_image import ResponsesImageAdapter
from services.t2i.gemini_image import GeminiImageAdapter
from services.t2i.t2i_adapter import (
    FalImageAdapter, GrokImageAdapter, ImageAPIAdapter, OpenAIGPTImageAdapter,
    OpenRouterImageAdapter, XAIGrokImagineAdapter,
)

class T2IAdapterFactory:
    """
    Factory for creating different T2IAdapter instances.
    """
    _adapters = {
        "image-api": ImageAPIAdapter,
        "xai-image": GrokImageAdapter,
        "gemini-image": GeminiImageAdapter,
        "fal-image": FalImageAdapter,
        "openrouter-image": OpenRouterImageAdapter,
        "xai-grok-imagine": XAIGrokImagineAdapter,
        "openai-gpt-image": OpenAIGPTImageAdapter,
        "openai-responses-image": ResponsesImageAdapter,
    }

    @staticmethod
    def create_adapter(adapter_name: str, **kwargs) -> T2IAdapter:
        """
        Creates and returns a T2IAdapter instance based on the given name.
        
        Args:
            adapter_name (str): The name of the adapter to create.
            **kwargs: Configuration arguments for the adapter's constructor (e.g., api_key, api_url).

        Returns:
            T2IAdapter: An instance of a concrete T2IAdapter.

        Raises:
            ValueError: If the adapter name is not supported.
        """
        adapter_class = T2IAdapterFactory._adapters.get(adapter_name.lower())
        
        if not adapter_class:
            raise ValueError(f"Unsupported T2I adapter: '{adapter_name}'. Supported adapters are: {list(T2IAdapterFactory._adapters.keys())}")
        
        try:
            # Instantiate the correct adapter class with the provided kwargs
            return adapter_class(**kwargs)
        except TypeError as e:
            print(f"Error creating adapter '{adapter_name}'. Check the required arguments for {adapter_name}.")
            raise e

# T2I管理器
class T2IManager:
    def __init__(self, t2i_adapter, image_cache_dir: str | Path | None = None):
        self.image_cache_dir = Path(image_cache_dir) if image_cache_dir is not None else get_app_paths().generated_dir / "images"
        self.cache_num = 10  # Max number of cached images
        self.index = 0       # Index for circular caching

        self.image_cache_dir.mkdir(exist_ok=True, parents=True)
        # Use the adapter for T2I operations
        self.t2i_adapter: Optional[T2IAdapter] = t2i_adapter

    def t2i(self, prompt: str, **kwargs) -> Optional[str]:
        """
        Generates T2I image using the currently set adapter and returns the file path.
        """
        if not self.t2i_adapter:
            print("Error: T2I adapter is not set.")
            return None

        print(f"Generating image for prompt: '{prompt[:50]}...'")

        requested_file_path = kwargs.pop("file_path", None)
        if requested_file_path:
            file_path = Path(requested_file_path)
            file_path.parent.mkdir(parents=True, exist_ok=True)
        else:
            # Determine the file path for caching
            file_path = self.image_cache_dir / f'{self.index % self.cache_num}.png'
            self.index += 1
        
        # The adapter handles the specifics of the image generation
        return self.t2i_adapter.generate_image(
            prompt=prompt,
            file_path=file_path.as_posix(),
            **kwargs
        )
