from infrastructure.paths import get_app_paths
from services.tts.tts_adapter import (
    EdgeTTSAdapter,
    ElevenLabsTTSAdapter,
    FishAudioTTSAdapter,
    MiniMaxTTSAdapter,
    OpenAITTSAdapter,
    TTSAdapter,
)

class TTSAdapterFactory:
    """
    Factory for creating different TTSAdapter instances.
    """
    _adapters = {
        'edge-tts': EdgeTTSAdapter,
        'openai-tts': OpenAITTSAdapter,
        'elevenlabs': ElevenLabsTTSAdapter,
        'minimax-tts': MiniMaxTTSAdapter,
        'fish-audio': FishAudioTTSAdapter,
    }

    @staticmethod
    def create_adapter(adapter_name: str, **kwargs) -> TTSAdapter:
        """
        Creates and returns a TTSAdapter instance based on the given name.
        
        Args:
            adapter_name (str): The name of the adapter to create (e.g., 'elevenlabs').
            **kwargs: Configuration arguments for the adapter's constructor (e.g., api_key, work_path).

        Returns:
            TTSAdapter: An instance of a concrete TTSAdapter.

        Raises:
            ValueError: If the adapter name is not supported.
        """
        adapter_class = TTSAdapterFactory._adapters.get(adapter_name.lower())
        
        if not adapter_class:
            raise ValueError(f"Unsupported TTS adapter: '{adapter_name}'. Supported adapters are: {list(TTSAdapterFactory._adapters.keys())}")
        
        try:
            # Instantiate the correct adapter class with the provided kwargs
            return adapter_class(**kwargs)
        except TypeError as e:
            print(f"Error creating adapter '{adapter_name}'. Check the required arguments.")
            raise e


#  TTS管理器
class TTSManager:
    def __init__(self):
        self.audio_cache_dir = get_app_paths().tts_audio_dir
        self.cache_num = 100
        self.index = 0

        self.audio_cache_dir.mkdir(exist_ok=True, parents=True)
        # Use the adapter for TTS operations
        self.tts_adapter = None
        self.last_error = ""

        self.voice_language = "ja"  # Default voice language is Japanese

    def set_tts_adapter(self, adapter: TTSAdapter):
        """Allows switching the TTS adapter at runtime."""
        self.tts_adapter = adapter

    def generate_tts(self, text, text_processor=None, character_name=None, speed_factor=None):
        """Generates TTS audio using the currently set adapter."""
        print("Generating speech")
        self.last_error = ""
        
        # Pre-process the text using the provided processor
        if text_processor:
            text = text_processor.remove_parentheses(text)
            text = text_processor.html_to_plain_text(text)
            language = text_processor.decide_language(text)
            text = text_processor.replace_names(text)
            if language != self.voice_language:
                text = text_processor.libre_translate(text, source=language, target=self.voice_language)
        # The adapter handles the specifics of the TTS generation
        file_path = self.audio_cache_dir / f"{self.index % self.cache_num}.wav"
        self.index += 1
        
        result = self.tts_adapter.generate_speech(
            text=text,
            file_path=file_path.as_posix(),
            text_lang=self.voice_language,
            character_name=character_name,
            speed_factor=speed_factor,
        )
        if not result:
            self.last_error = str(getattr(self.tts_adapter, "last_error", "") or "TTS did not return an audio file")
        return result

    def set_language(self, language):
        """Sets the voice language."""
        self.voice_language = language
