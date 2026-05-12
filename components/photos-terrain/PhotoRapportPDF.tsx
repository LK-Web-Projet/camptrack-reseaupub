"use client"

import { Document, Page, Text, View, Image, StyleSheet } from "@react-pdf/renderer"
import { format } from "date-fns"
import { fr } from "date-fns/locale"

const TYPE_LABELS: Record<string, string> = {
  journalier: "Journalier",
  hebdomadaire: "Hebdomadaire",
  mensuel: "Mensuel",
}

interface Photo {
  id_photo: string
  url: string
  lieu_nom: string
  lieu_ville: string | null
  objet: string | null
  created_at: string
  campagne: { id_campagne: string; nom_campagne: string }
  auteur: { id_user: string; nom: string; prenom: string }
}

interface RapportData {
  type: string
  periode: { debut: string; fin: string }
  total: number
  photos: Photo[]
}

const styles = StyleSheet.create({
  page: { padding: 30, fontFamily: "Helvetica", fontSize: 10 },
  header: { marginBottom: 20, borderBottom: 1, borderColor: "#e5e7eb", paddingBottom: 12 },
  title: { fontSize: 18, fontFamily: "Helvetica-Bold", color: "#be185d", marginBottom: 4 },
  subtitle: { fontSize: 11, color: "#6b7280" },
  stat: { fontSize: 11, color: "#374151", marginTop: 4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 16 },
  card: { width: "47%", border: 1, borderColor: "#e5e7eb", borderRadius: 6, overflow: "hidden", marginBottom: 12 },
  cardImage: { width: "100%", height: 120, objectFit: "cover" },
  cardBody: { padding: 6, gap: 2 },
  cardLieu: { fontSize: 9, fontFamily: "Helvetica-Bold", color: "#374151" },
  cardInfo: { fontSize: 8, color: "#6b7280" },
  footer: { position: "absolute", bottom: 20, left: 30, right: 30, textAlign: "center", fontSize: 8, color: "#9ca3af" },
})

export function PhotoRapportPDF({ rapport }: { rapport: RapportData }) {
  const dateDebut = format(new Date(rapport.periode.debut), "dd MMMM yyyy", { locale: fr })
  const dateFin = format(new Date(rapport.periode.fin), "dd MMMM yyyy", { locale: fr })

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.title}>Rapport Photos Terrain — {TYPE_LABELS[rapport.type]}</Text>
          <Text style={styles.subtitle}>
            Période : {dateDebut}{rapport.type !== "journalier" ? ` → ${dateFin}` : ""}
          </Text>
          <Text style={styles.stat}>{rapport.total} photo(s) enregistrée(s)</Text>
        </View>

        <View style={styles.grid}>
          {rapport.photos.map(photo => (
            <View key={photo.id_photo} style={styles.card}>
              <Image src={photo.url} style={styles.cardImage} />
              <View style={styles.cardBody}>
                <Text style={styles.cardLieu}>
                  {photo.lieu_nom}{photo.lieu_ville ? `, ${photo.lieu_ville}` : ""}
                </Text>
                <Text style={styles.cardInfo}>{photo.campagne.nom_campagne}</Text>
                {photo.objet ? <Text style={styles.cardInfo}>{photo.objet}</Text> : null}
                <Text style={styles.cardInfo}>
                  {format(new Date(photo.created_at), "dd/MM/yyyy HH:mm")} — {photo.auteur.prenom} {photo.auteur.nom}
                </Text>
              </View>
            </View>
          ))}
        </View>

        <Text style={styles.footer}>
          Généré le {format(new Date(), "dd/MM/yyyy à HH:mm")} — CampTrack
        </Text>
      </Page>
    </Document>
  )
}
