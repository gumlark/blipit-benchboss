// The two divisions of a conference must be distinguishable. North can still
// appear once in the East and once in the West. Existing seasons are read as-is.
export function groupNames(conferences: string[], divisions: string[]) {
  const display = (raw: string) => raw.trim().replace(/\s+/g, " ");
  const names = {
    conferences: conferences.map(display),
    divisions: divisions.map(display),
  };
  const problem = () => {
    const missing = "Name both conferences and all four divisions.";
    for (const [i, conference] of names.conferences.entries()) {
      const field = "Conference " + (i + 1);
      if (!conference) return { field, message: missing };
      if (i && conference.toLowerCase() === names.conferences[0].toLowerCase())
        return { field, message: "Give the two conferences different names." };
      const first = 2 * i;
      for (const index of [first, first + 1]) {
        const division = names.divisions[index];
        const field = "Division " + (index + 1);
        if (!division) return { field, message: missing };
        if (index !== first && division.toLowerCase() === names.divisions[first].toLowerCase())
          return {
            field,
            message: "Give the two divisions in " + conference + " different names.",
          };
      }
    }
    return undefined;
  };
  return { names, problem: problem() };
}
