import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Printer, Download } from "lucide-react";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";

export interface TicketData {
  sede: string;
  habitacion: string;
  huesped: { nombre: string; dni: string; direccion?: string | null };
  plan: string;
  checkIn: Date;
  checkOut: Date;
  total: number;
  metodoPago: string;
  observaciones?: string | null;
  acompanantes?: { nombre: string; dni?: string | null }[];
  titulo?: string;
  lineasExtra?: { label: string; value: string }[];
  empresa?: {
    razon_social?: string | null;
    nombre_comercial?: string | null;
    ruc?: string | null;
    direccion?: string | null;
    logo_url?: string | null;
  } | null;
}

const fmtDT = (d: Date) =>
  d.toLocaleString("es-PE", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: false,
  });

export function CheckInTicket({ data, onPrint }: { data: TicketData; onPrint?: () => void | Promise<void> }) {
  const ref = useRef<HTMLDivElement>(null);

  const handlePrint = async () => {
    if (onPrint) {
      // El padre decide cómo imprimir (QZ Tray silencioso + corte automático).
      await onPrint();
      return;
    }
    window.print();
  };

  const handleDownload = async () => {
    if (!ref.current) return;
    const canvas = await html2canvas(ref.current, {
      backgroundColor: "#ffffff",
      scale: 3,
      useCORS: true,
    });
    const imgData = canvas.toDataURL("image/png");
    // 80mm width — height proporcional
    const pdfWidth = 80;
    const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: [pdfWidth, pdfHeight],
    });
    pdf.addImage(imgData, "PNG", 0, 0, pdfWidth, pdfHeight);
    const fileName = `Ticket_${data.habitacion}_${Date.now()}.pdf`;
    pdf.save(fileName);
  };

  return (
    <div className="space-y-3">
      <div ref={ref} className="print-ticket" id="ticket-print">
        {data.empresa?.logo_url && (
          <div className="t-center"><img src={data.empresa.logo_url} alt="" style={{ maxHeight: 48, maxWidth: "70%" }} /></div>
        )}
        <div className="t-center t-xl">
          {(data.empresa?.nombre_comercial || data.empresa?.razon_social || "MI EMPRESA").toUpperCase()}
        </div>
        {data.empresa?.razon_social && data.empresa.nombre_comercial && data.empresa.razon_social !== data.empresa.nombre_comercial && (
          <div className="t-center t-sm">{data.empresa.razon_social}</div>
        )}
        {data.empresa?.ruc && <div className="t-center t-sm">RUC: {data.empresa.ruc}</div>}
        {data.empresa?.direccion && <div className="t-center t-sm">{data.empresa.direccion}</div>}
        <div className="t-center t-sm">{data.sede}</div>
        <hr className="t-sep" />
        <div className="t-center t-bold">{data.titulo ?? "COMPROBANTE DE INGRESO"}</div>
        <div className="t-center t-sm">{fmtDT(new Date())}</div>
        <hr className="t-sep" />

        <div className="t-bold">HUÉSPED</div>
        <div>{data.huesped.nombre}</div>
        <div className="t-sm">DNI: {data.huesped.dni}</div>
        {data.huesped.direccion && <div className="t-sm">Dir: {data.huesped.direccion}</div>}

        {data.acompanantes && data.acompanantes.length > 0 && (
          <>
            <hr className="t-sep" />
            <div className="t-bold">ACOMPAÑANTES</div>
            {data.acompanantes.map((a, i) => (
              <div key={i} className="t-sm">
                {i + 1}. {a.nombre}{a.dni ? ` — DNI ${a.dni}` : ""}
              </div>
            ))}
          </>
        )}

        <hr className="t-sep" />
        <div className="t-row"><span>Habitación:</span><span className="t-bold">{data.habitacion}</span></div>
        <div className="t-row"><span>Plan:</span><span>{data.plan}</span></div>
        <div className="t-row"><span>Ingreso:</span><span>{fmtDT(data.checkIn)}</span></div>
        <div className="t-row"><span>Salida:</span><span>{fmtDT(data.checkOut)}</span></div>

        <hr className="t-sep" />
        {data.lineasExtra?.map((l, i) => (
          <div key={i} className="t-row"><span>{l.label}</span><span>{l.value}</span></div>
        ))}
        <div className="t-row t-lg"><span>TOTAL</span><span>S/ {data.total.toFixed(2)}</span></div>
        <div className="t-row"><span>Pago:</span><span className="t-bold">{data.metodoPago.toUpperCase()}</span></div>

        {data.observaciones && (
          <>
            <hr className="t-sep" />
            <div className="t-sm">Obs: {data.observaciones}</div>
          </>
        )}

        <hr className="t-sep" />
        <div style={{ marginTop: 24 }} className="t-center t-sm">
          ............................................
        </div>
        <div className="t-center t-sm">Firma del Huésped</div>
        <div className="t-center t-sm" style={{ marginTop: 8 }}>¡Gracias por su preferencia!</div>
      </div>

      <div className="grid grid-cols-2 gap-2 no-print">
        <Button onClick={handlePrint} size="lg">
          <Printer className="h-5 w-5" />
          Imprimir Ticket
        </Button>
        <Button onClick={handleDownload} size="lg" variant="outline">
          <Download className="h-5 w-5" />
          Descargar Ticket
        </Button>
      </div>
    </div>
  );
}
