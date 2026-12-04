const STATUS = {
  pending: { label: 'En attente', className: 'pending', detail: 'Votre demande attend une vérification.' },
  verified: { label: 'Vérifié', className: 'verified', detail: 'Votre identité a été vérifiée.' },
  rejected: { label: 'Rejeté', className: 'rejected', detail: 'Corrigez vos informations avant de soumettre une nouvelle demande.' },
  none: { label: 'À compléter', className: 'none', detail: 'Envoyez les documents requis pour démarrer la vérification.' }
};

export default function KycStatusCard({ status = 'none' }) {
  const current = STATUS[status] || STATUS.none;

  return (
    <section className={`kyc-status-card is-${current.className}`}>
      <div>
        <p className="eyebrow">Vérification vendeur · KYC</p>
        <h3>Identité du vendeur <span className={`kyc-badge ${current.className}`}>{current.label}</span></h3>
        <p>{current.detail} {status === 'verified' ? 'La publication publique est autorisée.' : 'La publication publique reste désactivée tant que le compte n’est pas vérifié.'}</p>
      </div>
    </section>
  );
}