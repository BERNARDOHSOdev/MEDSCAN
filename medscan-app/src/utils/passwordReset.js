// Same rules the API applies to a new password.
export function newPasswordProblem(password, confirm) {
  if (!password) return "Digite a nova senha.";
  if (password.length < 8) return "Use pelo menos 8 caracteres.";
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) return "Inclua uma letra maiúscula, uma minúscula e um número.";
  if (password !== confirm) return "As duas senhas não são iguais.";
  return "";
}
export const looksLikeResetToken = token => typeof token === "string" && /^[A-Za-z0-9_-]{40,64}$/.test(token);
