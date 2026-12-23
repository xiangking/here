import re
from html import unescape
import requests

name_map = {
}

class TextProcessor:
    """桌面精灵运行层的 TTS 文本清洗工具。"""
    def __init__(self):
        pass
    
    def decide_language(self, text: str) -> str:
        """根据文本内容判断语言（日语、中文、英语）"""
        if re.search(r'[\u3040-\u309F\u30A0-\u30FF]', text):
            return 'ja'
        if re.search(r'[\u4e00-\u9fa5]', text):
            return 'zh'
        if re.search(r'[a-zA-Z]', text):
            return 'en'
        return 'ja'

    def html_to_plain_text(self, html):
        """Convert the small HTML subset used by chat."""
        text = re.sub(r"<\s*br\s*/?>", "\n", str(html or ""), flags=re.IGNORECASE)
        text = re.sub(r"</\s*(?:p|div|li)\s*>", "\n", text, flags=re.IGNORECASE)
        return unescape(re.sub(r"<[^>]+>", "", text)).strip()

    def remove_parentheses(self, text):
        """移除所有动作描写"""
        text = re.sub(r'\([^()]*\)', '', text)
        text = re.sub(r'（[^()]*）', '', text)  # 处理中文括号
        text = re.sub(r'\*.*?\*', '', text, flags=re.DOTALL)
        return text.strip()

    def replace_names(self, text):
        """替换文本中的角色名为对应的日语名"""
        for name, japanese_name in name_map.items():
            text = text.replace(name, japanese_name)
        return text

    def libre_translate(self, text, source='zh', target='ja'):
        '''使用LibreTranslate API进行翻译'''
        url = "https://api.mymemory.translated.net/get"
        params = {
            "q": text,
            "langpair": f"{source}|{target}"
        }
        response = requests.get(url, params=params)
        return response.json()['responseData']['translatedText']
