/**
 * Bulletin d'adhésion d'un document Grist neuf : le modèle HTML est une
 * ligne de la table `Modele` (chaque association le retouche dans Grist), la
 * formule remplace ses repères `{{…}}` par les valeurs de l'adhésion,
 * échappées. Converti en PDF par `/api/adhesion/bulletin` (docs/bulletin-pdf.md).
 */
export const BULLETIN_TYPE = "Bulletin d'adhésion";

export const BULLETIN_MODELE = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<style>
@page { size: A4; margin: 18mm; }
body { font-family: Arial, Helvetica, sans-serif; font-size: 12px; line-height: 1.5; color: #1a1a1a; }
header { display: flex; align-items: center; gap: 16px; border-bottom: 2px solid #1a1a1a; padding-bottom: 12px; }
header img { max-height: 70px; max-width: 180px; }
h1 { font-size: 20px; margin: 22px 0 8px; }
h2 { font-size: 14px; margin: 20px 0 6px; }
table { width: 100%; border-collapse: collapse; }
td { padding: 4px 6px; border-bottom: 1px solid #ddd; vertical-align: top; }
td:first-child { width: 32%; color: #555; }
.membre { margin-bottom: 12px; }
.signature { margin-top: 36px; display: flex; justify-content: space-between; }
</style>
</head>
<body>
<header>
{{Logo}}
<div><strong>{{Association}}</strong><br>{{Adresse_association}}<br>{{Identifiants}}</div>
</header>
<h1>Bulletin d'adhésion {{Saison}}</h1>
<h2>Membres</h2>
{{Membres}}
<h2>Cotisation</h2>
<p><strong>{{Cotisation}}</strong> : {{Montant}} €</p>
<p>{{Description_cotisation}}</p>
<div class="signature"><span>Fait le : ____________________</span><span>Signature : ______________________________</span></div>
</body>
</html>
`;

export const BULLETIN_FORMULE = `def esc(v):
  return str(v or '').replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('"', '&quot;')

def fiche(m):
  lignes = [
    ('Nom et prénom', m.Nom_complet),
    ('Adresse', m.Adresse),
    ('Code postal et commune', ((m.Code_Postal or '') + ' ' + (m.Commune or '')).strip()),
    ('Téléphone', ' / '.join(t for t in (m.Telephone_Fixe, m.Telephone_Mobile) if t)),
    ('E-mail', m.Email),
  ]
  return '<table class="membre">' + ''.join('<tr><td>' + l + '</td><td>' + esc(v) + '</td></tr>' for l, v in lignes) + '</table>'

html = Modele.lookupOne(Type="Bulletin d'adhésion").Modele or ''
a = Association.lookupOne()
valeurs = {
  'Logo': '<img src="' + esc(a.URL_Logo_principal) + '" alt="">' if a.URL_Logo_principal else '',
  'Association': esc(a.Nom),
  'Adresse_association': esc(' '.join(str(x) for x in (a.Siege, a.CP, a.Commune) if x)),
  'Identifiants': esc(' · '.join(n + ' ' + str(v) for n, v in (('RNA', a.RNA), ('SIRET', a.SIREN_SIRET)) if v)),
  'Saison': esc($Saison.Nom),
  'Membres': ''.join(fiche(m) for m in $Membres),
  'Cotisation': esc($Cotisation.Label),
  'Montant': '{:.2f}'.format($Montant_du or 0).replace('.', ','),
  'Description_cotisation': esc($Cotisation.Description),
}
for nom, valeur in valeurs.items():
  html = html.replace('{{' + nom + '}}', valeur)
return html`;
