import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { isAfterDue, isPaymentOnOrBeforeDue } from './dateHelpers';
import { formatCurrency } from './helpers';

async function loadImageAsDataUrl(url) {
  if (!url) return null;
  try {
    // If it's already a data URL, return directly
    if (typeof url === 'string' && url.startsWith('data:')) return url;
    const res = await fetch(url);
    const blob = await res.blob();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch (e) {
    console.warn('No se pudo cargar logo para PDF:', e);
    return null;
  }
}

export async function exportFiadosPDF(client, movimientos = [], options = {}) {
  if (!client) {
    console.error('Cliente no proporcionado');
    return;
  }

  const { company = {}, sales = [] } = options;

  try {
    const doc = new jsPDF('p', 'mm', 'a4');
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    let yPosition = 15;

    // ====== COMPANY HEADER (logo + datos) ======
    if (company && (company.name || company.logo)) {
      const logoData = company.logo ? await loadImageAsDataUrl(company.logo) : null;
      if (logoData) {
        try {
          // draw logo at x=15, y=10 with max width 30mm keeping aspect
          doc.addImage(logoData, 'PNG', 15, 10, 30, 30, undefined, 'FAST');
        } catch (e) {
          // fallback: ignore image errors
        }
      }

      // company text block on the right of logo
      const startX = logoData ? 50 : 15;
      doc.setFontSize(12);
      doc.setFont(undefined, 'bold');
      if (company.name) doc.text(String(company.name), startX, 18);
      doc.setFontSize(9);
      doc.setFont(undefined, 'normal');
      if (company.address) doc.text(`Dirección: ${company.address}`, startX, 24);
      if (company.phone) doc.text(`Tel: ${company.phone}`, startX, 29);
      if (company.email) doc.text(`Email: ${company.email}`, startX, 34);

      yPosition = 45;
    }

    // ========== ENCABEZADO ==========
    doc.setFontSize(18);
    doc.setFont(undefined, 'bold');
    doc.text('ESTADO DE CUENTA', pageWidth / 2, yPosition, { align: 'center' });
    yPosition += 8;

    doc.setFontSize(10);
    doc.setFont(undefined, 'normal');
    doc.text('CLIENTE FIADO', pageWidth / 2, yPosition, { align: 'center' });
    yPosition += 7;

    doc.setFontSize(9);
    doc.text(`Fecha de emisión: ${new Date().toLocaleDateString('es-ES')}`, pageWidth / 2, yPosition, { align: 'center' });
    yPosition += 10;

    // ========== DATOS DEL CLIENTE ==========
    doc.setFontSize(10);
    doc.setFont(undefined, 'bold');
    doc.text('DATOS DEL CLIENTE', 15, yPosition);
    yPosition += 6;

    doc.setFont(undefined, 'normal');
    doc.setFontSize(9);
    
    const clientInfo = [
      { label: 'Nombre:', value: client.nombre || '-' },
      { label: 'DNI/Cédula:', value: client.dni || '-' },
      { label: 'Teléfono:', value: client.telefono || '-' },
      { label: 'Dirección:', value: client.direccion || '-' },
      { label: 'Límite de crédito:', value: formatCurrency(client.limite || 0) },
    ];

    clientInfo.forEach((info) => {
      doc.text(info.label, 15, yPosition);
      doc.text(info.value, 50, yPosition);
      yPosition += 5;
    });

    yPosition += 5;

    // ========== RESUMEN DE DEUDA ==========
    const totalDebt = movimientos.reduce((s, m) => s + Number(m.amount || 0), 0);
    const totalPaid = movimientos.reduce(
      (s, m) => s + (m.payments || []).reduce((sp, pp) => sp + Number(pp.amount || 0), 0),
      0
    );
    const remaining = Math.max(0, totalDebt - totalPaid);
    const percentPaid = totalDebt > 0 ? Math.round((totalPaid / totalDebt) * 100) : 0;

    doc.setFontSize(10);
    doc.setFont(undefined, 'bold');
    doc.text('RESUMEN DE DEUDA', 15, yPosition);
    yPosition += 6;

    doc.setFont(undefined, 'normal');
    doc.setFontSize(9);
    doc.text(`Total adeudado: ${formatCurrency(totalDebt)}`, 15, yPosition);
    yPosition += 5;
    doc.text(`Total pagado: ${formatCurrency(totalPaid)}`, 15, yPosition);
    yPosition += 5;
    doc.text(`Saldo pendiente: ${formatCurrency(remaining)}`, 15, yPosition);
    yPosition += 5;
    doc.text(`Porcentaje pagado: ${percentPaid}%`, 15, yPosition);
    yPosition += 8;

    // ========== TABLA DE BOLETAS ==========
    if (movimientos && movimientos.length > 0) {
      const tableData = movimientos.map((m) => {
        const mTotal = Number(m.amount || 0);
        const mPaid = (m.payments || []).reduce((s, p) => s + Number(p.amount || 0), 0);
        const mRemaining = Math.max(0, mTotal - mPaid);
        const mPercent = mTotal > 0 ? Math.round((mPaid / mTotal) * 100) : 0;

        let status = '❌ Pendiente';
        if (mRemaining <= 0) {
          status = '✓ Pagado';
        } else if (m.dueDate) {
          if (isAfterDue(new Date(), m.dueDate)) {
            status = '⚠ VENCIDO';
          } else {
            const daysLeft = Math.ceil((new Date(m.dueDate) - new Date()) / (1000 * 60 * 60 * 24));
            if (daysLeft <= 3) {
              status = `⏰ Por vencer (${daysLeft}d)`;
            }
          }
        }

        return [
          m.dateTaken || '-',
          m.dueDate ? new Date(m.dueDate).toLocaleDateString('es-ES') : 'Sin vencimiento',
          formatCurrency(mTotal),
          formatCurrency(mPaid),
          formatCurrency(mRemaining),
          `${mPercent}%`,
          status,
          m.note || '-',
        ];
      });

      autoTable(doc, {
        head: [['Fecha Tomada', 'Vencimiento', 'Monto', 'Pagado', 'Pendiente', '%', 'Estado', 'Nota']],
        body: tableData,
        startY: yPosition,
        margin: { top: 15, right: 15, left: 15, bottom: 15 },
        styles: {
          fontSize: 8,
          cellPadding: 2,
          overflow: 'linebreak',
          halign: 'center',
          valign: 'middle',
        },
        headStyles: {
          fillColor: [41, 128, 185],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 9,
        },
        alternateRowStyles: {
          fillColor: [240, 240, 240],
        },
        bodyStyles: {
          textColor: [0, 0, 0],
        },
      });

      yPosition = doc.lastAutoTable.finalY + 8;

      // ====== AGREGAR DETALLE DE PRODUCTOS POR BOLETA (SI HAY saleId) ======
      for (let i = 0; i < movimientos.length; i++) {
        const m = movimientos[i];
        if (!m.saleId) continue;
        const sale = (sales || []).find(s => String(s.id) === String(m.saleId));
        if (!sale) continue;

        // Guardar espacio para encabezado
        if (yPosition > pageHeight - 60) { doc.addPage(); yPosition = 15; }
        doc.setFontSize(10);
        doc.setFont(undefined, 'bold');
        doc.text(`Detalle Boleta (ID: ${sale.id}) — Total: ${formatCurrency(sale.total || 0)}`, 15, yPosition);
        yPosition += 6;

        // Crear tablas simples de productos
        doc.setFont(undefined, 'normal');
        doc.setFontSize(9);
        const prodLines = (sale.items || []).map(it => {
          const delivered = (m.entregado || sale.entregado) ? 'Sí' : 'No';
          const deliveredAt = m.entregadoAt || sale.entregadoAt || '-';
          return `${it.name} x${it.qty} — ${it.price ? formatCurrency(it.price) : '-'} — Entregado: ${delivered}${deliveredAt && deliveredAt !== '-' ? ` (${deliveredAt})` : ''}`;
        });

        prodLines.forEach(line => {
          if (yPosition > pageHeight - 30) { doc.addPage(); yPosition = 15; }
          doc.text(`- ${line}`, 18, yPosition);
          yPosition += 5;
        });

        yPosition += 6;
      }

      // ========== TABLA DE PAGOS DETALLADOS ==========
      const hasPayments = movimientos.some((m) => (m.payments || []).length > 0);

      if (hasPayments) {
        // Verificar si cabe en la página actual
        if (yPosition > pageHeight - 60) {
          doc.addPage();
          yPosition = 15;
        }

        doc.setFontSize(10);
        doc.setFont(undefined, 'bold');
        doc.text('DETALLE DE PAGOS REALIZADOS POR BOLETA', 15, yPosition);
        yPosition += 6;

        // Crear tabla de pagos con toda la información
        const paymentsData = [];
        movimientos.forEach((m, movIndex) => {
          if ((m.payments || []).length > 0) {
            const boleta = `Boleta ${movIndex + 1}`;
            m.payments.forEach((p, pIndex) => {
              const onTime = m.dueDate ? isPaymentOnOrBeforeDue(p.date, m.dueDate) : true;
              const paymentDate = new Date(p.date);
              
              paymentsData.push([
                boleta + (pIndex > 0 ? ` (pago ${pIndex + 1})` : ''),
                paymentDate.toLocaleDateString('es-ES'),
                paymentDate.toLocaleTimeString('es-ES'),
                formatCurrency(p.amount),
                p.method || 'efectivo',
                onTime ? '✓ A tiempo' : '✗ VENCIDO',
              ]);
            });
          }
        });

        if (paymentsData.length > 0) {
          autoTable(doc, {
            head: [['Boleta', 'Fecha', 'Hora', 'Monto', 'Método', 'Estado']],
            body: paymentsData,
            startY: yPosition,
            margin: { top: 15, right: 15, left: 15, bottom: 15 },
            styles: {
              fontSize: 8,
              cellPadding: 2,
              overflow: 'linebreak',
              halign: 'center',
              valign: 'middle',
            },
            headStyles: {
              fillColor: [46, 125, 50],
              textColor: [255, 255, 255],
              fontStyle: 'bold',
              fontSize: 9,
            },
            alternateRowStyles: {
              fillColor: [240, 248, 245],
            },
            bodyStyles: {
              textColor: [0, 0, 0],
            },
          });
        }
      }
    } else {
      // Si no hay movimientos
      doc.setFontSize(10);
      doc.setFont(undefined, 'italic');
      doc.text('No hay movimientos registrados para este cliente.', 15, yPosition);
    }

    // ========== PIE DE PÁGINA ==========
    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(7);
      doc.setFont(undefined, 'normal');
      doc.text(
        `Página ${i} de ${pageCount}`,
        pageWidth / 2,
        pageHeight - 8,
        { align: 'center' }
      );
      doc.text(
        `Generado: ${new Date().toLocaleString('es-ES')}`,
        15,
        pageHeight - 8
      );
    }

    // ========== DESCARGAR ==========
    const fileName = `Estado_Cuenta_${(client.nombre || 'cliente').replace(/[^a-z0-9]/gi, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`;
    doc.save(fileName);
    
    return true;
  } catch (error) {
    console.error('Error generando PDF:', error);
    alert('Error al generar el PDF: ' + error.message);
    throw error;
  }
}
