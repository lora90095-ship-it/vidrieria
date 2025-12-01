import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatCurrency } from './helpers';

async function loadImageAsDataUrl(url) {
  if (!url) return null;
  try {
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

export async function exportSalePDF(sale, options = {}) {
  if (!sale) throw new Error('Sale no proporcionada');
  const { company = {} } = options;

  try {
    const doc = new jsPDF('p', 'mm', 'a4');
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    let y = 12;

    // Header: logo + company info
    const logoData = company.logo ? await loadImageAsDataUrl(company.logo) : null;
    if (logoData) {
      try { doc.addImage(logoData, 'PNG', 15, 10, 30, 30, undefined, 'FAST'); } catch (e) { }
    }
    const infoX = logoData ? 50 : 15;
    doc.setFontSize(14);
    doc.setFont(undefined, 'bold');
    if (company.name) doc.text(String(company.name), infoX, 14);
    doc.setFontSize(9);
    doc.setFont(undefined, 'normal');
    if (company.address) doc.text(`Dirección: ${company.address}`, infoX, 18);
    if (company.phone) doc.text(`Tel: ${company.phone}`, infoX, 22);
    if (company.email) doc.text(`Email: ${company.email}`, infoX, 26);

    // Title
    doc.setFontSize(16);
    doc.setFont(undefined, 'bold');
    doc.text('BOLETA DE VENTA', pageWidth - 15, 18, { align: 'right' });
    y = 40;

    // Sale metadata
    doc.setFontSize(9);
    doc.setFont(undefined, 'normal');
    doc.text(`ID: ${sale.id}`, 15, y);
    doc.text(`Fecha: ${new Date(sale.date).toLocaleString()}`, pageWidth - 15, y, { align: 'right' });
    y += 6;
    doc.text(`Método: ${sale.metodoPago || 'N/A'}`, 15, y);
    doc.text(`Tipo: ${sale.type || '-'}`, pageWidth - 15, y, { align: 'right' });
    y += 8;

    // Cliente
    doc.setFont(undefined, 'bold');
    doc.text('Cliente', 15, y);
    doc.setFont(undefined, 'normal');
    const clienteName = sale.clienteContacto?.nombre || sale.clienteFiado || '-';
    doc.text(`Nombre: ${clienteName}`, 15, y + 6);
    if (sale.clienteContacto && sale.clienteContacto.mode === 'phone') doc.text(`Tel: ${sale.clienteContacto.value || '-'}`, 15, y + 11);
    if (sale.clienteContacto && sale.clienteContacto.mode === 'email') doc.text(`Email: ${sale.clienteContacto.value || '-'}`, 15, y + 11);
    y += 18;

    // Items table
    const items = sale.items || [];
    const body = items.map(it => [it.name || '-', String(it.qty || 0), formatCurrency(it.price || 0), formatCurrency((Number(it.price || 0) * Number(it.qty || 0)) || 0)]);
    autoTable(doc, {
      head: [['Producto', 'Cantidad', 'Precio Unit.', 'Subtotal']],
      body,
      startY: y,
      margin: { left: 15, right: 15 },
      styles: { fontSize: 9 },
      headStyles: { fillColor: [60, 60, 60], textColor: [255,255,255] }
    });
    y = doc.lastAutoTable ? doc.lastAutoTable.finalY + 6 : y + 60;

    // Totals
    doc.setFont(undefined, 'bold');
    doc.text('Total:', pageWidth - 60, y);
    doc.setFont(undefined, 'normal');
    doc.text(formatCurrency(sale.total || 0), pageWidth - 15, y, { align: 'right' });
    y += 8;

    // Payments
    if ((sale.payments || []).length > 0) {
      doc.setFont(undefined, 'bold');
      doc.text('Pagos', 15, y);
      y += 6;
      const pbody = (sale.payments || []).map(p => [new Date(p.date).toLocaleDateString(), new Date(p.date).toLocaleTimeString(), formatCurrency(p.amount || 0), p.method || '']);
      autoTable(doc, {
        head: [['Fecha', 'Hora', 'Monto', 'Método']],
        body: pbody,
        startY: y,
        margin: { left: 15, right: 15 },
        styles: { fontSize: 9 },
        headStyles: { fillColor: [70, 130, 180], textColor: [255,255,255] }
      });
      y = doc.lastAutoTable ? doc.lastAutoTable.finalY + 6 : y + 36;
    }

    // Delivery / Status
    const entregado = sale.entregado ? 'Sí' : 'No';
    const entregadoAt = sale.entregadoAt ? new Date(sale.entregadoAt).toLocaleString() : '-';
    doc.text(`Entregado: ${entregado}`, 15, y);
    doc.text(`Entregado en: ${entregadoAt}`, 15, y + 6);
    y += 12;

    // Footer: page + generated
    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(7);
      doc.text(`Página ${i} de ${pageCount}`, pageWidth / 2, pageHeight - 8, { align: 'center' });
      doc.text(`Generado: ${new Date().toLocaleString()}`, 15, pageHeight - 8);
    }

    const fileName = `Boleta_${(clienteName || 'cliente').toString().replace(/[^a-z0-9]/gi, '_')}_${(sale.id||'').toString()}.pdf`;
    doc.save(fileName);
    return true;
  } catch (e) {
    console.error('Error creando boleta PDF', e);
    throw e;
  }
}
