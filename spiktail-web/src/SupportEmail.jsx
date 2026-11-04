export function SupportEmail({children='support@spiketailtasks.com',subject='Spiketail support'}) {
  return <a href={`mailto:support@spiketailtasks.com?subject=${encodeURIComponent(subject)}`}>{children}</a>;
}
