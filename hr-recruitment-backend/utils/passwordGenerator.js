function generateTemporaryPassword() {
  const uppercaseChars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const lowercaseChars = 'abcdefghijklmnopqrstuvwxyz';
  const numberChars = '0123456789';
  const specialChars = '@#$!%*?&';
  
  const prefixes = ['Temp@', 'Hr#', 'Int#'];
  const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
  
  let suffixChars = [];
  // Guarantee one lowercase, one number, and one uppercase in the suffix
  suffixChars.push(lowercaseChars.charAt(Math.floor(Math.random() * lowercaseChars.length)));
  suffixChars.push(numberChars.charAt(Math.floor(Math.random() * numberChars.length)));
  suffixChars.push(uppercaseChars.charAt(Math.floor(Math.random() * uppercaseChars.length)));
  
  // Fill remaining suffix slots to reach 6 characters
  const allChars = uppercaseChars + lowercaseChars + numberChars + specialChars;
  for (let i = 0; i < 3; i++) {
    suffixChars.push(allChars.charAt(Math.floor(Math.random() * allChars.length)));
  }
  
  // Fisher-Yates Shuffle
  for (let i = suffixChars.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = suffixChars[i];
    suffixChars[i] = suffixChars[j];
    suffixChars[j] = temp;
  }
  
  return prefix + suffixChars.join('');
}

module.exports = { generateTemporaryPassword };
