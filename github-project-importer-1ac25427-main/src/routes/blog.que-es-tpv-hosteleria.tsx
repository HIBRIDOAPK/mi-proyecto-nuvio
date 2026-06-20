import { createFileRoute, Link } from "@tanstack/react-router";

const CANONICAL = "https://nuvio-veltaf.lovable.app/blog/que-es-tpv-hosteleria";
const TITLE = "Qué es un TPV de Hostelería: Guía Completa 2026";
const DESC =
  "Descubre qué es un TPV de hostelería, cómo funciona, ventajas, módulos clave y cuánto cuesta. Guía práctica para restaurantes, bares y hoteles.";

export const Route = createFileRoute("/blog/que-es-tpv-hosteleria")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { name: "keywords", content: "tpv hosteleria, tpv hostelería, tpv restaurante, software tpv bar, punto de venta hostelería" },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "article" },
      { property: "og:url", content: CANONICAL },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: TITLE },
      { name: "twitter:description", content: DESC },
    ],
    links: [{ rel: "canonical", href: CANONICAL }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Article",
          headline: TITLE,
          description: DESC,
          author: { "@type": "Organization", name: "Nuvio-VelTaf" },
          publisher: { "@type": "Organization", name: "Nuvio-VelTaf" },
          datePublished: "2026-06-07",
          dateModified: "2026-06-07",
          mainEntityOfPage: CANONICAL,
        }),
      },
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: [
            {
              "@type": "Question",
              name: "¿Qué es un TPV de hostelería?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "Un TPV (Terminal Punto de Venta) de hostelería es el software y hardware que centraliza la toma de comandas, cobros, gestión de mesas, inventario y reportes en restaurantes, bares y hoteles.",
              },
            },
            {
              "@type": "Question",
              name: "¿Cuánto cuesta un TPV para un restaurante?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "Las soluciones modernas en la nube parten desde 0€ de hardware reutilizando una tablet, con suscripciones mensuales desde 25–80€ por sede según funcionalidad. Los TPV tradicionales con hardware dedicado cuestan entre 800€ y 2.500€ por terminal.",
              },
            },
            {
              "@type": "Question",
              name: "¿Qué módulos debe tener un buen TPV de hostelería?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "Toma de comandas táctil, gestión de mesas y salas, impresión en cocina, cobros con múltiples métodos de pago, control de stock, reportes en tiempo real, gestión de empleados y, cada vez más, pedidos online y reservas.",
              },
            },
          ],
        }),
      },
    ],
  }),
  component: ArticuloTpvHosteleria,
});

function ArticuloTpvHosteleria() {
  return (
    <article className="mx-auto max-w-3xl px-6 py-16 prose prose-slate dark:prose-invert">
      <nav className="text-sm text-muted-foreground mb-6">
        <Link to="/" className="hover:underline">Inicio</Link> / Blog / TPV hostelería
      </nav>

      <h1 className="text-4xl font-bold tracking-tight">{TITLE}</h1>
      <p className="text-lg text-muted-foreground mt-3">{DESC}</p>

      <section className="mt-10">
        <h2>¿Qué es un TPV de hostelería?</h2>
        <p>
          Un <strong>TPV de hostelería</strong> (Terminal Punto de Venta) es la combinación de
          software y hardware diseñada específicamente para restaurantes, bares, cafeterías y
          hoteles. A diferencia de una simple caja registradora, un TPV moderno automatiza la
          toma de comandas, el envío a cocina, los cobros, el control de stock y la analítica
          del negocio desde una única pantalla táctil.
        </p>
      </section>

      <section>
        <h2>Cómo funciona un TPV en un restaurante o bar</h2>
        <p>
          El flujo típico empieza cuando un camarero abre una mesa en la pantalla táctil, añade
          los productos del menú y envía la comanda. La impresora de cocina o la pantalla KDS
          recibe la orden al instante, evitando errores de comunicación. Al terminar, el TPV
          imprime el ticket, cobra (efectivo, tarjeta, Bizum) y descuenta automáticamente los
          ingredientes del inventario.
        </p>
      </section>

      <section>
        <h2>Ventajas clave de digitalizar tu hostelería</h2>
        <ul>
          <li><strong>Menos errores de comanda:</strong> la cocina ve exactamente lo que pidió el cliente.</li>
          <li><strong>Cobros más rápidos:</strong> hasta un 30% menos de tiempo en mesa por servicio.</li>
          <li><strong>Control de stock en tiempo real:</strong> sabes qué se vende y qué necesitas reponer.</li>
          <li><strong>Reportes ejecutivos:</strong> ventas por turno, producto estrella, márgenes.</li>
          <li><strong>Cumplimiento fiscal:</strong> tickets conformes a la normativa vigente.</li>
          <li><strong>Multisede:</strong> consolida varias sucursales en un único panel.</li>
        </ul>
      </section>

      <section>
        <h2>Módulos que no pueden faltar</h2>
        <ol>
          <li>Toma de comandas táctil con planos de sala.</li>
          <li>Impresión en cocina y barra, o pantallas KDS.</li>
          <li>Cobros con múltiples métodos de pago y propinas.</li>
          <li>Control de inventario y mermas.</li>
          <li>Gestión de empleados, turnos y arqueos de caja.</li>
          <li>Reportes y dashboards en tiempo real.</li>
          <li>Pedidos online, QR a la mesa y reservas.</li>
        </ol>
      </section>

      <section>
        <h2>¿Cuánto cuesta un TPV de hostelería?</h2>
        <p>
          Los TPV en la nube modernos parten de <strong>25–80€/mes por sede</strong>, sin
          hardware propietario. Las soluciones tradicionales con terminal dedicado oscilan
          entre <strong>800€ y 2.500€ por puesto</strong>, más mantenimiento anual. La
          tendencia clara es el modelo SaaS por su menor inversión inicial y actualizaciones
          continuas.
        </p>
      </section>

      <section>
        <h2>Cómo elegir el TPV correcto</h2>
        <p>
          Prioriza: facilidad de uso del personal, soporte en tu idioma, integración con
          impresoras y datáfonos, capacidad multisede, módulo de reservas si gestionas
          hotelería y exportación de datos al gestor. Evita ataduras a hardware propietario.
        </p>
      </section>

      <section className="mt-12 rounded-2xl border bg-card p-8 not-prose">
        <h2 className="text-2xl font-bold mb-2">Prueba Nuvio-VelTaf gratis</h2>
        <p className="text-muted-foreground mb-4">
          ERP todo en uno para hoteles, restaurantes y tiendas. Comandas, cobros, stock y
          reportes desde el primer día.
        </p>
        <Link
          to="/auth"
          className="inline-flex items-center justify-center rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        >
          Crear cuenta gratis
        </Link>
      </section>
    </article>
  );
}
