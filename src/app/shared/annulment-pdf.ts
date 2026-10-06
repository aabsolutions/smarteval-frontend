/**
 * Nota asignada al anular, sobre 10. Fallback para intentos anulados antes de
 * existir `annulledGrade`: se deriva de score/maxScore.
 */
export function annulledGradeOf(attempt: any): number {
  if (attempt?.annulledGrade != null) return attempt.annulledGrade;
  return attempt?.maxScore > 0 ? (attempt.score / attempt.maxScore) * 10 : 0;
}

/**
 * Bloque pdfmake con el recuadro rojo de "ANULADO" para los reportes de un
 * intento. Devuelve null si el intento no está anulado, así cada generador
 * puede hacer `if (block) content.push(block)`.
 */
export function buildAnnulmentPdfBlock(attempt: any): any | null {
  if (!attempt?.isAnnulled) return null;

  const fmt = (n: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(n ?? 0);

  return {
    table: {
      widths: ['*'],
      body: [
        [{ text: 'ANULADO', bold: true, fontSize: 18, color: '#ffffff', alignment: 'center', margin: [0, 6, 0, 6] }],
        [{
          stack: [
            { text: [{ text: 'Motivo: ', bold: true }, attempt.annulmentReason || '—'], margin: [0, 0, 0, 4] },
            { text: [{ text: 'Calificación asignada: ', bold: true }, `${fmt(annulledGradeOf(attempt))} / 10`] }
          ],
          color: '#7f1d1d',
          fontSize: 10,
          margin: [10, 8, 10, 8]
        }]
      ]
    },
    layout: {
      fillColor: (rowIndex: number) => rowIndex === 0 ? '#dc2626' : '#fee2e2',
      hLineWidth: () => 1.5,
      vLineWidth: () => 1.5,
      hLineColor: () => '#dc2626',
      vLineColor: () => '#dc2626'
    },
    margin: [0, 0, 0, 20]
  };
}
