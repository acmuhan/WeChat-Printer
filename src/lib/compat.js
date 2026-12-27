import printerText from '../../printable-text.js';
import printerResponse from '../../print-response.js';
import printerAccountType from '../../account-type.js';

export const { printableText, containsUnsupportedText, unsupportedCharacters } = printerText;
export const { isSidExpired } = printerResponse;
export const {
  accountTypeText,
  hasAccountType,
  normalizeAccountType,
  accountTypeForPayload,
  isDeviceConfigured,
} = printerAccountType;
