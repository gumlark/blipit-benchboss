/** Static game status. It never interrupts a shift or announces every navigation. */
export function BetaNote({ children }: { children: string }) {
  return (
    <p className="dynasty-note">
      <strong>Hockey Dynasty is in beta.</strong> {children}
    </p>
  );
}
