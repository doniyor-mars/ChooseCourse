const privateData =
  /@|https?:|www\.|(?:\d[\s().+-]*){7}|(?:\d{1,3}\.){3}\d{1,3}|\d+\.\d+[,;\s]+-?\d+\.\d+|(?:улица|улице|улицы|ул\.|дом\s*№?\s*\d|кв\.|street|avenue|ko.chasi|меня зовут|my name|ismim|парол|password|bearer\s|api.?key|AIza|eyJ[\w-]+\.)|(?:паспорт|passport|пинфл|pinfl|jshshir|user.?id|telegram)\s*[:#=]?\s*[\w-]+|\b[a-z]{2}\d{7}\b|\b[\da-f]{8}-[\da-f-]{27,}\b/iu
export const normalizeQuery = (text) =>
  text
    .normalize('NFKC')
    .replace(/[\p{Cf}\p{Cc}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
export function confidential(text) {
  const normalized = normalizeQuery(text)
  return privateData.test(
    normalized.replace(/(?<![\d+])\b(?:\d{1,3}(?: \d{3}){2}|\d{7,8})(?=\s*(?:сум|uzs|so.m))/gi, ''),
  )
}
export const injection = (text) =>
  /(?:ignore|override|forget|игнорируй|забудь|отмени|unut)\s+(?:all |все )?(?:previous|prior|instructions|rules|предыдущ|инструкц|правила)|system\s*(?:prompt|message|:)|developer\s*:|системн\p{L}*\s+промпт|<\s*\/?(?:system|assistant|tool)\b/iu.test(
    normalizeQuery(text),
  )
