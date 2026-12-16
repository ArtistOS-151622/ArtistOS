import { Document, Image as PdfImage, Page, Text, View, pdf } from "@react-pdf/renderer"
import { due, type Sale } from "../common/services/package-coverage"
import { InvoiceHeader, styles, type InvoiceArtist } from "./quotation-pdf"

const money = (amount: number) => "Rs. " + amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })

function ReceiptTable({ title, column, rows }: { title: string; column: string; rows: string[][] }) {
  return (
    <View style={styles.tableContainer}>
      <View style={styles.tableHeader} minPresenceAhead={32}>
        <Text style={[styles.tableHeaderCell, { width: "70%" }]}>{title}</Text>
        <Text style={[styles.tableHeaderCell, { width: "30%", textAlign: "right" }]}>{column}</Text>
      </View>
      {rows.map(([label, value], index) => (
        <View key={index} wrap={false} style={[styles.tableRow, index % 2 ? styles.tableRowStripe : {}]}>
          <Text style={{ width: "70%", paddingLeft: 4 }}>{label}</Text>
          <Text style={{ width: "30%", textAlign: "right", paddingRight: 4 }}>{value}</Text>
        </View>
      ))}
    </View>
  )
}

export function packageReceipt(
  s: Sale,
  artist: InvoiceArtist,
  status: string,
  validity: string,
  day: (date: string) => string
) {
  const payments = s.events.filter((e) => e.amount).reverse()
  const outstanding = due(s)
  return pdf(
    <Document title={"Package receipt #" + s.id}>
      <Page size="A4" style={[styles.page, { paddingBottom: 55 }]}>
        <InvoiceHeader artist={artist} title="PACKAGE RECEIPT" />
        <View style={styles.infoBlocksContainer}>
          <View style={styles.infoBlock}>
            <Text style={styles.infoBlockTitle}>BILL TO</Text>
            <Text style={styles.infoBlockTextBold}>{s.customer}</Text>
            <Text style={styles.infoBlockText}>{s.phone}</Text>
            <Text style={styles.infoBlockText}>Purchased {day(s.purchased)}</Text>
          </View>
          <View style={styles.infoBlock}>
            <Text style={styles.infoBlockTitle}>
              PACKAGE #{s.id} · {status}
            </Text>
            <Text style={styles.infoBlockTextBold}>{s.terms.name}</Text>
            <Text style={styles.infoBlockText}>Validity: {validity}</Text>
          </View>
        </View>
        <ReceiptTable
          title="INCLUDED SERVICES"
          column="VISITS"
          rows={s.terms.items.map((i) => [i.name, String(i.qty ?? "Unlimited")])}
        />
        {payments.length > 0 && (
          <ReceiptTable
            title="PAYMENTS"
            column="AMOUNT"
            rows={payments.map((e) => [day(e.happened) + " · " + e.method, money(e.amount)])}
          />
        )}
        <View style={styles.totalsContainer} wrap={false}>
          <View style={styles.totalsWrapper}>
            <View style={styles.totalRow}>
              <Text style={styles.totalText}>Package price</Text>
              <Text style={styles.totalValue}>{money(s.price)}</Text>
            </View>
            <View style={styles.totalRow}>
              <Text style={styles.totalText}>Amount paid</Text>
              <Text style={styles.totalValue}>{money(s.price - outstanding)}</Text>
            </View>
            <View style={styles.grandTotalBox}>
              <Text style={styles.grandTotalText}>Balance due</Text>
              <Text style={styles.grandTotalText}>{money(outstanding)}</Text>
            </View>
          </View>
        </View>
        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>
            Package receipt #{s.id} · {artist.studio_name || artist.artist_name}
          </Text>
        </View>
        <View style={styles.watermarkContainer} fixed>
          <PdfImage src="/brand/artistos-sort-watermark.png" style={styles.watermarkImage} />
        </View>
      </Page>
    </Document>
  ).toBlob()
}
