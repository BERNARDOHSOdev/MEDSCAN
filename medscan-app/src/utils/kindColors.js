// One color per kind of record, the same on Início, Prontuário and the forms.
// Few hues and softened on purpose: green, blue, purple, amber, rose and red.
const ROSE = "#C0607A", ROSE_DARK = "#EBA0B8";
export function kindColors(colors, isDark = false) {
  const rose = isDark ? ROSE_DARK : ROSE;
  return {
    report: colors.primary,
    medication: colors.primary,
    appointment: colors.info,
    lab: colors.info,
    vaccine: colors.purple,
    symptom: colors.alertText,
    vital: rose,
    cycle: rose,
    allergy: colors.danger
  };
}
