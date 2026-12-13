/** Türkiye telefon numarasını WhatsApp biçimine (90XXXXXXXXXX) çevirir; geçersizse '' döner. */
export function whatsappNumber(raw = '') {
  let d = String(raw).replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = `90${d.slice(1)}`;
  else if (d.length === 10 && d.startsWith('5')) d = `90${d}`;
  return /^\d{11,15}$/.test(d) ? d : '';
}

export const whatsappLink = (phone, text) => {
  const n = whatsappNumber(phone);
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : '';
};

/** Gmail'de yeni ileti penceresini hazır doldurulmuş açar. */
export const gmailLink = (to, subject, body) =>
  `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

export const mailtoLink = (to, subject, body) =>
  `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
