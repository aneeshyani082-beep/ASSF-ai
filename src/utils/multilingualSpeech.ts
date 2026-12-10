export interface LanguageSpec {
  bcp47: string;
  label: string;
  isAuto: boolean;
}

const LANGUAGE_NAME_TO_BCP47: Array<[RegExp, string, string]> = [
  [/\b(english|eng)\b/i, 'en-US', 'English'],
  [/\b(hindi|hinglish)\b/i, 'hi-IN', 'Hindi'],
  [/\b(urdu)\b/i, 'ur-PK', 'Urdu'],
  [/\b(arabic|arabi)\b/i, 'ar-SA', 'Arabic'],
  [/\b(persian|farsi)\b/i, 'fa-IR', 'Persian'],
  [/\b(pashto|pushto)\b/i, 'ps-AF', 'Pashto'],
  [/\b(sindhi)\b/i, 'sd-PK', 'Sindhi'],
  [/\b(punjabi)\b/i, 'pa-IN', 'Punjabi'],
  [/\b(bengali|bangla)\b/i, 'bn-IN', 'Bengali'],
  [/\b(tamil)\b/i, 'ta-IN', 'Tamil'],
  [/\b(telugu)\b/i, 'te-IN', 'Telugu'],
  [/\b(kannada)\b/i, 'kn-IN', 'Kannada'],
  [/\b(malayalam)\b/i, 'ml-IN', 'Malayalam'],
  [/\b(marathi)\b/i, 'mr-IN', 'Marathi'],
  [/\b(gujarati)\b/i, 'gu-IN', 'Gujarati'],
  [/\b(odia|oriya)\b/i, 'or-IN', 'Odia'],
  [/\b(assamese)\b/i, 'as-IN', 'Assamese'],
  [/\b(nepali)\b/i, 'ne-NP', 'Nepali'],
  [/\b(sinhala|sinhalese)\b/i, 'si-LK', 'Sinhala'],
  [/\b(spanish|espanol|español|castellano)\b/i, 'es-ES', 'Spanish'],
  [/\b(french|francais|français)\b/i, 'fr-FR', 'French'],
  [/\b(german|deutsch)\b/i, 'de-DE', 'German'],
  [/\b(portuguese|portugues|português)\b/i, 'pt-BR', 'Portuguese'],
  [/\b(italian|italiano)\b/i, 'it-IT', 'Italian'],
  [/\b(russian|russkiy)\b/i, 'ru-RU', 'Russian'],
  [/\b(ukrainian)\b/i, 'uk-UA', 'Ukrainian'],
  [/\b(japanese|nihongo)\b/i, 'ja-JP', 'Japanese'],
  [/\b(korean|hangul)\b/i, 'ko-KR', 'Korean'],
  [/\b(chinese|mandarin|cantonese)\b/i, 'zh-CN', 'Chinese'],
  [/\b(turkish|turkce|türkçe)\b/i, 'tr-TR', 'Turkish'],
  [/\b(indonesian|bahasa\s+indonesia)\b/i, 'id-ID', 'Indonesian'],
  [/\b(malay|bahasa\s+melayu)\b/i, 'ms-MY', 'Malay'],
  [/\b(filipino|tagalog)\b/i, 'fil-PH', 'Filipino'],
  [/\b(thai)\b/i, 'th-TH', 'Thai'],
  [/\b(vietnamese)\b/i, 'vi-VN', 'Vietnamese'],
  [/\b(dutch|nederlands)\b/i, 'nl-NL', 'Dutch'],
  [/\b(polish|polski)\b/i, 'pl-PL', 'Polish'],
  [/\b(greek)\b/i, 'el-GR', 'Greek'],
  [/\b(hebrew)\b/i, 'he-IL', 'Hebrew'],
  [/\b(swahili|kiswahili)\b/i, 'sw-KE', 'Swahili'],
  [/\b(amharic)\b/i, 'am-ET', 'Amharic'],
  [/\b(swedish|svenska)\b/i, 'sv-SE', 'Swedish'],
  [/\b(norwegian|norsk)\b/i, 'nb-NO', 'Norwegian'],
  [/\b(danish|dansk)\b/i, 'da-DK', 'Danish'],
  [/\b(finnish|suomi)\b/i, 'fi-FI', 'Finnish'],
  [/\b(czech)\b/i, 'cs-CZ', 'Czech'],
  [/\b(romanian)\b/i, 'ro-RO', 'Romanian'],
  [/\b(hungarian)\b/i, 'hu-HU', 'Hungarian'],
  [/\b(georgian)\b/i, 'ka-GE', 'Georgian'],
  [/\b(armenian)\b/i, 'hy-AM', 'Armenian'],
  [/\b(khmer)\b/i, 'km-KH', 'Khmer'],
  [/\b(burmese|myanmar)\b/i, 'my-MM', 'Burmese'],
  [/\b(uzbek)\b/i, 'uz-UZ', 'Uzbek'],
  [/\b(kazakh)\b/i, 'kk-KZ', 'Kazakh'],
  [/\b(somali)\b/i, 'so-SO', 'Somali'],
  [/\b(yoruba)\b/i, 'yo-NG', 'Yoruba'],
  [/\b(zulu)\b/i, 'zu-ZA', 'Zulu'],
];

/**
 * Detects language & BCP-47 voice code directly from any Unicode script or common Latin phrasing.
 */
export function detectLanguageFromText(text: string): LanguageSpec {
  const sample = (text || '').trim();
  if (!sample) {
    return { bcp47: 'en-US', label: 'English', isAuto: true };
  }

  // Script-first detection (100% deterministic across scripts)
  if (/[\u0900-\u097F]/.test(sample)) return { bcp47: 'hi-IN', label: 'Hindi / Devanagari', isAuto: true };
  if (/[\u0980-\u09FF]/.test(sample)) return { bcp47: 'bn-IN', label: 'Bengali / Assamese', isAuto: true };
  if (/[\u0A00-\u0A7F]/.test(sample)) return { bcp47: 'pa-IN', label: 'Punjabi', isAuto: true };
  if (/[\u0A80-\u0AFF]/.test(sample)) return { bcp47: 'gu-IN', label: 'Gujarati', isAuto: true };
  if (/[\u0B00-\u0B7F]/.test(sample)) return { bcp47: 'or-IN', label: 'Odia', isAuto: true };
  if (/[\u0B80-\u0BFF]/.test(sample)) return { bcp47: 'ta-IN', label: 'Tamil', isAuto: true };
  if (/[\u0C00-\u0C7F]/.test(sample)) return { bcp47: 'te-IN', label: 'Telugu', isAuto: true };
  if (/[\u0C80-\u0CFF]/.test(sample)) return { bcp47: 'kn-IN', label: 'Kannada', isAuto: true };
  if (/[\u0D00-\u0D7F]/.test(sample)) return { bcp47: 'ml-IN', label: 'Malayalam', isAuto: true };
  if (/[\u0D80-\u0DFF]/.test(sample)) return { bcp47: 'si-LK', label: 'Sinhala', isAuto: true };
  if (/[\u0E00-\u0E7F]/.test(sample)) return { bcp47: 'th-TH', label: 'Thai', isAuto: true };
  if (/[\u0E80-\u0EFF]/.test(sample)) return { bcp47: 'lo-LA', label: 'Lao', isAuto: true };
  if (/[\u1000-\u109F]/.test(sample)) return { bcp47: 'my-MM', label: 'Burmese', isAuto: true };
  if (/[\u1780-\u17FF]/.test(sample)) return { bcp47: 'km-KH', label: 'Khmer', isAuto: true };
  if (/[\u10A0-\u10FF]/.test(sample)) return { bcp47: 'ka-GE', label: 'Georgian', isAuto: true };
  if (/[\u0530-\u058F]/.test(sample)) return { bcp47: 'hy-AM', label: 'Armenian', isAuto: true };
  if (/[\u1200-\u137F]/.test(sample)) return { bcp47: 'am-ET', label: 'Amharic', isAuto: true };
  if (/[\u0590-\u05FF]/.test(sample)) return { bcp47: 'he-IL', label: 'Hebrew', isAuto: true };
  if (/[\u0370-\u03FF]/.test(sample)) return { bcp47: 'el-GR', label: 'Greek', isAuto: true };

  // Arabic vs Urdu vs Persian distinction
  if (/[\u0600-\u06FF\u0750-\u077F]/.test(sample)) {
    if (/[\u0679\u0688\u0691\u06BA\u06BE\u06C1\u06C3\u06D2]/.test(sample)) {
      return { bcp47: 'ur-PK', label: 'Urdu', isAuto: true };
    }
    if (/[\u067E\u0686\u0698\u06AF\u06CC]/.test(sample)) {
      return { bcp47: 'fa-IR', label: 'Persian / Urdu', isAuto: true };
    }
    return { bcp47: 'ar-SA', label: 'Arabic', isAuto: true };
  }

  // East Asian scripts
  if (/[\u3040-\u30FF]/.test(sample)) return { bcp47: 'ja-JP', label: 'Japanese', isAuto: true };
  if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(sample)) return { bcp47: 'ko-KR', label: 'Korean', isAuto: true };
  if (/[\u4E00-\u9FFF]/.test(sample)) return { bcp47: 'zh-CN', label: 'Chinese', isAuto: true };

  // Cyrillic
  if (/[\u0400-\u04FF]/.test(sample)) {
    if (/[\u0404\u0406\u0407\u0490\u0491]/.test(sample)) {
      return { bcp47: 'uk-UA', label: 'Ukrainian', isAuto: true };
    }
    return { bcp47: 'ru-RU', label: 'Russian', isAuto: true };
  }

  // Vietnamese tonal diacritics
  if (/[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(sample)) {
    return { bcp47: 'vi-VN', label: 'Vietnamese', isAuto: true };
  }

  // Common Latin-script languages via distinctive stopwords / characters
  const lower = sample.toLowerCase();
  if (/[ñ¿¡]/.test(sample) || /\b(hola|gracias|buenos días|cómo estás|qué|por qué|amigo|triste)\b/i.test(lower)) {
    return { bcp47: 'es-ES', label: 'Spanish', isAuto: true };
  }
  if (/\b(bonjour|merci|comment|pourquoi|salut|je suis|très|avec|triste|ami)\b/i.test(lower)) {
    return { bcp47: 'fr-FR', label: 'French', isAuto: true };
  }
  if (/[ßäöü]/i.test(sample) && /\b(hallo|danke|warum|wie geht|ich bin|guten|freund)\b/i.test(lower)) {
    return { bcp47: 'de-DE', label: 'German', isAuto: true };
  }
  if (/[ãõç]/i.test(sample) || /\b(olá|obrigado|tudo bem|você|por que|triste)\b/i.test(lower)) {
    return { bcp47: 'pt-BR', label: 'Portuguese', isAuto: true };
  }
  if (/\b(ciao|grazie|perché|come stai|amico|felice|triste)\b/i.test(lower)) {
    return { bcp47: 'it-IT', label: 'Italian', isAuto: true };
  }
  if (/[ğüşöçıİ]/i.test(sample) && /\b(merhaba|teşekkür|nasılsın|neden|arkadaş)\b/i.test(lower)) {
    return { bcp47: 'tr-TR', label: 'Turkish', isAuto: true };
  }
  if (/\b(kya|kaise|hain|nahi|karo|bhai|dost|pyaar|batao|samjhao|khush|udaas)\b/i.test(lower)) {
    return { bcp47: 'hi-IN', label: 'Hinglish / Hindi-Urdu', isAuto: true };
  }
  if (/\b(apa kabar|terima kasih|bagaimana|selamat|tolong|saya)\b/i.test(lower)) {
    return { bcp47: 'id-ID', label: 'Indonesian', isAuto: true };
  }
  if (/\b(habari|asante|tafadhali|rafiki|ninapenda)\b/i.test(lower)) {
    return { bcp47: 'sw-KE', label: 'Swahili', isAuto: true };
  }

  return { bcp47: 'en-US', label: 'English', isAuto: true };
}

/**
 * Resolves a UI language selector value ('auto' | BCP47 code | 'custom') + optional custom language text.
 */
export function resolveLanguageSpec(
  selectedLangCode: string,
  customLanguageInput = '',
  sampleText = ''
): LanguageSpec {
  if (selectedLangCode === 'custom') {
    const customTrimmed = customLanguageInput.trim();
    if (!customTrimmed) {
      return detectLanguageFromText(sampleText);
    }
    for (const [regex, bcp47, label] of LANGUAGE_NAME_TO_BCP47) {
      if (regex.test(customTrimmed)) {
        return { bcp47, label: customTrimmed || label, isAuto: false };
      }
    }
    // If user typed a BCP-47 code directly like "fr-CA" or "ps-AF"
    if (/^[a-z]{2,3}(-[A-Z]{2})?$/i.test(customTrimmed)) {
      return { bcp47: customTrimmed, label: customTrimmed, isAuto: false };
    }
    return { bcp47: detectLanguageFromText(sampleText).bcp47, label: customTrimmed, isAuto: false };
  }

  if (!selectedLangCode || selectedLangCode === 'auto') {
    return detectLanguageFromText(sampleText);
  }

  const matchedByCode = LANGUAGE_NAME_TO_BCP47.find(
    ([, code]) => code.toLowerCase() === selectedLangCode.toLowerCase()
  );
  return {
    bcp47: selectedLangCode,
    label: matchedByCode ? matchedByCode[2] : selectedLangCode,
    isAuto: false,
  };
}

export function detectSpeechRecognitionLang(
  selectedLangCode: string,
  customLanguageInput = ''
): string {
  if (selectedLangCode === 'custom') {
    const resolved = resolveLanguageSpec('custom', customLanguageInput, '');
    if (resolved.bcp47 && resolved.bcp47 !== 'en-US') return resolved.bcp47;
  }
  if (selectedLangCode && selectedLangCode !== 'auto' && selectedLangCode !== 'custom') {
    return selectedLangCode;
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language;
  }
  return 'en-US';
}

export function looksNonEnglishInput(text: string, selectedLangCode: string): boolean {
  if (selectedLangCode && selectedLangCode !== 'auto' && !/^en\b/i.test(selectedLangCode)) {
    return true;
  }
  const detected = detectLanguageFromText(text);
  return !detected.bcp47.toLowerCase().startsWith('en');
}

function splitIntoSpeechChunks(cleanText: string, maxLen = 220): string[] {
  const sentences = cleanText
    .replace(/\n+/g, '. ')
    .split(/(?<=[.!?।؟。！？])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length === 0) return cleanText ? [cleanText.slice(0, maxLen)] : [];

  const chunks: string[] = [];
  let current = '';
  for (const s of sentences) {
    if ((current + ' ' + s).trim().length <= maxLen) {
      current = (current + ' ' + s).trim();
    } else {
      if (current) chunks.push(current);
      if (s.length <= maxLen) {
        current = s;
      } else {
        chunks.push(s.slice(0, maxLen));
        current = '';
      }
    }
  }
  if (current) chunks.push(current);
  return chunks.slice(0, 5);
}

export function stopMultilingualSpeech(): void {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // Ignore browser TTS cancellation issues
  }
}

export interface SpeakMultilingualOptions {
  selectedLangCode?: string;
  customLanguageInput?: string;
  preferredLangTag?: string;
  pitch?: number;
  rate?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

export function speakMultilingualText(
  rawText: string,
  options: SpeakMultilingualOptions = {}
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

  stopMultilingualSpeech();

  const cleanSpeech = rawText
    .replace(/<<<ASSF_EDGE_DIFF>>>[\s\S]*?<<<END_ASSF_EDGE_DIFF>>>/g, '')
    .replace(/```[\s\S]*?```/g, 'Code ready on screen.')
    .replace(/\[.*?\]/g, '')
    .replace(/[#*_`]/g, '')
    .trim();

  if (!cleanSpeech) return;

  const {
    selectedLangCode = 'auto',
    customLanguageInput = '',
    preferredLangTag,
    pitch = 1.0,
    rate = 1.02,
    onStart,
    onEnd,
    onError,
  } = options;

  const resolvedSpec = preferredLangTag
    ? { bcp47: preferredLangTag, label: preferredLangTag, isAuto: false }
    : resolveLanguageSpec(selectedLangCode, customLanguageInput, cleanSpeech);

  const targetLang = resolvedSpec.bcp47 || 'en-US';
  const langPrefix = targetLang.split('-')[0].toLowerCase();

  let voices: SpeechSynthesisVoice[] = [];
  try {
    voices = window.speechSynthesis.getVoices();
  } catch {
    voices = [];
  }

  const matchedVoice =
    voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(`${langPrefix}-`)) ||
    voices.find((v) => v.lang.toLowerCase() === langPrefix) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));

  const chunks = splitIntoSpeechChunks(cleanSpeech);
  if (chunks.length === 0) return;

  chunks.forEach((chunk, index) => {
    try {
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.lang = targetLang;
      utterance.pitch = pitch;
      utterance.rate = rate;
      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }
      if (index === 0) {
        utterance.onstart = () => onStart?.();
      }
      if (index === chunks.length - 1) {
        utterance.onend = () => onEnd?.();
      }
      utterance.onerror = () => {
        if (index === chunks.length - 1) onError?.();
      };
      window.speechSynthesis.speak(utterance);
    } catch {
      onError?.();
    }
  });
}
