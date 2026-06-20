export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      acompanantes: {
        Row: {
          created_at: string
          dni: string | null
          edad: number | null
          huesped_id: string
          id: string
          nombre: string
          observaciones: string | null
        }
        Insert: {
          created_at?: string
          dni?: string | null
          edad?: number | null
          huesped_id: string
          id?: string
          nombre: string
          observaciones?: string | null
        }
        Update: {
          created_at?: string
          dni?: string | null
          edad?: number | null
          huesped_id?: string
          id?: string
          nombre?: string
          observaciones?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "acompanantes_huesped_id_fkey"
            columns: ["huesped_id"]
            isOneToOne: false
            referencedRelation: "huespedes"
            referencedColumns: ["id"]
          },
        ]
      }
      auditoria: {
        Row: {
          accion: string
          created_at: string
          datos: Json | null
          id: string
          registro_id: string | null
          tabla: string
          usuario_id: string | null
        }
        Insert: {
          accion: string
          created_at?: string
          datos?: Json | null
          id?: string
          registro_id?: string | null
          tabla: string
          usuario_id?: string | null
        }
        Update: {
          accion?: string
          created_at?: string
          datos?: Json | null
          id?: string
          registro_id?: string | null
          tabla?: string
          usuario_id?: string | null
        }
        Relationships: []
      }
      caja: {
        Row: {
          fecha: string
          id: string
          monto: number
          observaciones: string | null
          sede_id: string
          tipo: Database["public"]["Enums"]["caja_tipo"]
          usuario_id: string | null
        }
        Insert: {
          fecha?: string
          id?: string
          monto?: number
          observaciones?: string | null
          sede_id: string
          tipo: Database["public"]["Enums"]["caja_tipo"]
          usuario_id?: string | null
        }
        Update: {
          fecha?: string
          id?: string
          monto?: number
          observaciones?: string | null
          sede_id?: string
          tipo?: Database["public"]["Enums"]["caja_tipo"]
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "caja_sede_id_fkey"
            columns: ["sede_id"]
            isOneToOne: false
            referencedRelation: "sedes"
            referencedColumns: ["id"]
          },
        ]
      }
      caja_gastos: {
        Row: {
          categoria: string
          comprobante_url: string | null
          created_at: string
          created_by: string | null
          descripcion: string | null
          id: string
          monto: number
          sede_id: string
          turno_id: string
        }
        Insert: {
          categoria: string
          comprobante_url?: string | null
          created_at?: string
          created_by?: string | null
          descripcion?: string | null
          id?: string
          monto: number
          sede_id: string
          turno_id: string
        }
        Update: {
          categoria?: string
          comprobante_url?: string | null
          created_at?: string
          created_by?: string | null
          descripcion?: string | null
          id?: string
          monto?: number
          sede_id?: string
          turno_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "caja_gastos_sede_id_fkey"
            columns: ["sede_id"]
            isOneToOne: false
            referencedRelation: "sedes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "caja_gastos_turno_id_fkey"
            columns: ["turno_id"]
            isOneToOne: false
            referencedRelation: "caja_turnos"
            referencedColumns: ["id"]
          },
        ]
      }
      caja_turnos: {
        Row: {
          created_at: string
          diferencia: number | null
          estado: Database["public"]["Enums"]["caja_turno_estado"]
          fecha_apertura: string
          fecha_cierre: string | null
          id: string
          monto_esperado: number | null
          monto_inicial: number
          monto_real: number | null
          observaciones: string | null
          sede_id: string
          total_gastos: number
          total_hospedajes: number
          total_ventas: number
          updated_at: string
          usuario_id: string
          usuario_nombre: string | null
        }
        Insert: {
          created_at?: string
          diferencia?: number | null
          estado?: Database["public"]["Enums"]["caja_turno_estado"]
          fecha_apertura?: string
          fecha_cierre?: string | null
          id?: string
          monto_esperado?: number | null
          monto_inicial?: number
          monto_real?: number | null
          observaciones?: string | null
          sede_id: string
          total_gastos?: number
          total_hospedajes?: number
          total_ventas?: number
          updated_at?: string
          usuario_id: string
          usuario_nombre?: string | null
        }
        Update: {
          created_at?: string
          diferencia?: number | null
          estado?: Database["public"]["Enums"]["caja_turno_estado"]
          fecha_apertura?: string
          fecha_cierre?: string | null
          id?: string
          monto_esperado?: number | null
          monto_inicial?: number
          monto_real?: number | null
          observaciones?: string | null
          sede_id?: string
          total_gastos?: number
          total_hospedajes?: number
          total_ventas?: number
          updated_at?: string
          usuario_id?: string
          usuario_nombre?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "caja_turnos_sede_id_fkey"
            columns: ["sede_id"]
            isOneToOne: false
            referencedRelation: "sedes"
            referencedColumns: ["id"]
          },
        ]
      }
      configuraciones: {
        Row: {
          created_at: string
          direccion: string | null
          id: string
          impresora_default_id: string | null
          logo_url: string | null
          nombre_hostal: string
          razon_social: string | null
          ruc: string | null
          sede_id: string | null
          telefono: string | null
          updated_at: string
          whatsapp_admin: string | null
          whatsapp_base_url: string | null
          whatsapp_destinatarios: Json
        }
        Insert: {
          created_at?: string
          direccion?: string | null
          id?: string
          impresora_default_id?: string | null
          logo_url?: string | null
          nombre_hostal?: string
          razon_social?: string | null
          ruc?: string | null
          sede_id?: string | null
          telefono?: string | null
          updated_at?: string
          whatsapp_admin?: string | null
          whatsapp_base_url?: string | null
          whatsapp_destinatarios?: Json
        }
        Update: {
          created_at?: string
          direccion?: string | null
          id?: string
          impresora_default_id?: string | null
          logo_url?: string | null
          nombre_hostal?: string
          razon_social?: string | null
          ruc?: string | null
          sede_id?: string | null
          telefono?: string | null
          updated_at?: string
          whatsapp_admin?: string | null
          whatsapp_base_url?: string | null
          whatsapp_destinatarios?: Json
        }
        Relationships: [
          {
            foreignKeyName: "configuraciones_impresora_default_id_fkey"
            columns: ["impresora_default_id"]
            isOneToOne: false
            referencedRelation: "impresoras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "configuraciones_sede_id_fkey"
            columns: ["sede_id"]
            isOneToOne: false
            referencedRelation: "sedes"
            referencedColumns: ["id"]
          },
        ]
      }
      detalle_ventas: {
        Row: {
          cantidad: number
          id: string
          precio_unitario: number
          producto_id: string
          subtotal: number
          venta_id: string
        }
        Insert: {
          cantidad: number
          id?: string
          precio_unitario: number
          producto_id: string
          subtotal: number
          venta_id: string
        }
        Update: {
          cantidad?: number
          id?: string
          precio_unitario?: number
          producto_id?: string
          subtotal?: number
          venta_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "detalle_ventas_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "detalle_ventas_venta_id_fkey"
            columns: ["venta_id"]
            isOneToOne: false
            referencedRelation: "ventas"
            referencedColumns: ["id"]
          },
        ]
      }
      empresa: {
        Row: {
          correo: string | null
          created_at: string
          direccion: string | null
          id: string
          logo_url: string | null
          moneda: string
          nombre_comercial: string | null
          razon_social: string
          ruc: string | null
          sitio_web: string | null
          telefono: string | null
          updated_at: string
          zona_horaria: string
        }
        Insert: {
          correo?: string | null
          created_at?: string
          direccion?: string | null
          id?: string
          logo_url?: string | null
          moneda?: string
          nombre_comercial?: string | null
          razon_social?: string
          ruc?: string | null
          sitio_web?: string | null
          telefono?: string | null
          updated_at?: string
          zona_horaria?: string
        }
        Update: {
          correo?: string | null
          created_at?: string
          direccion?: string | null
          id?: string
          logo_url?: string | null
          moneda?: string
          nombre_comercial?: string | null
          razon_social?: string
          ruc?: string | null
          sitio_web?: string | null
          telefono?: string | null
          updated_at?: string
          zona_horaria?: string
        }
        Relationships: []
      }
      estadias: {
        Row: {
          check_in: string
          check_out_esperado: string
          check_out_real: string | null
          created_at: string
          descuento: number
          estado: Database["public"]["Enums"]["estadia_estado"]
          habitacion_id: string
          huesped_id: string
          id: string
          metodo_pago: Database["public"]["Enums"]["metodo_pago"]
          modificador_opcion_id: string | null
          observaciones: string | null
          plan_id: string | null
          referencia_pago: string | null
          sede_id: string
          total: number
          updated_at: string
          usuario_id: string | null
          voucher_url: string | null
        }
        Insert: {
          check_in?: string
          check_out_esperado: string
          check_out_real?: string | null
          created_at?: string
          descuento?: number
          estado?: Database["public"]["Enums"]["estadia_estado"]
          habitacion_id: string
          huesped_id: string
          id?: string
          metodo_pago?: Database["public"]["Enums"]["metodo_pago"]
          modificador_opcion_id?: string | null
          observaciones?: string | null
          plan_id?: string | null
          referencia_pago?: string | null
          sede_id: string
          total?: number
          updated_at?: string
          usuario_id?: string | null
          voucher_url?: string | null
        }
        Update: {
          check_in?: string
          check_out_esperado?: string
          check_out_real?: string | null
          created_at?: string
          descuento?: number
          estado?: Database["public"]["Enums"]["estadia_estado"]
          habitacion_id?: string
          huesped_id?: string
          id?: string
          metodo_pago?: Database["public"]["Enums"]["metodo_pago"]
          modificador_opcion_id?: string | null
          observaciones?: string | null
          plan_id?: string | null
          referencia_pago?: string | null
          sede_id?: string
          total?: number
          updated_at?: string
          usuario_id?: string | null
          voucher_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "estadias_habitacion_id_fkey"
            columns: ["habitacion_id"]
            isOneToOne: false
            referencedRelation: "habitaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estadias_huesped_id_fkey"
            columns: ["huesped_id"]
            isOneToOne: false
            referencedRelation: "huespedes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estadias_modificador_opcion_id_fkey"
            columns: ["modificador_opcion_id"]
            isOneToOne: false
            referencedRelation: "modificador_opciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estadias_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "planes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estadias_sede_id_fkey"
            columns: ["sede_id"]
            isOneToOne: false
            referencedRelation: "sedes"
            referencedColumns: ["id"]
          },
        ]
      }
      habitacion_modificadores: {
        Row: {
          habitacion_id: string
          modificador_id: string
        }
        Insert: {
          habitacion_id: string
          modificador_id: string
        }
        Update: {
          habitacion_id?: string
          modificador_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "habitacion_modificadores_habitacion_id_fkey"
            columns: ["habitacion_id"]
            isOneToOne: false
            referencedRelation: "habitaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "habitacion_modificadores_modificador_id_fkey"
            columns: ["modificador_id"]
            isOneToOne: false
            referencedRelation: "modificadores"
            referencedColumns: ["id"]
          },
        ]
      }
      habitaciones: {
        Row: {
          created_at: string
          estado: Database["public"]["Enums"]["habitacion_estado"]
          id: string
          numero: string
          observaciones: string | null
          piso: number
          precio_base: number
          sede_id: string
          tipo: Database["public"]["Enums"]["habitacion_tipo"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          estado?: Database["public"]["Enums"]["habitacion_estado"]
          id?: string
          numero: string
          observaciones?: string | null
          piso?: number
          precio_base?: number
          sede_id: string
          tipo: Database["public"]["Enums"]["habitacion_tipo"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          estado?: Database["public"]["Enums"]["habitacion_estado"]
          id?: string
          numero?: string
          observaciones?: string | null
          piso?: number
          precio_base?: number
          sede_id?: string
          tipo?: Database["public"]["Enums"]["habitacion_tipo"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "habitaciones_sede_id_fkey"
            columns: ["sede_id"]
            isOneToOne: false
            referencedRelation: "sedes"
            referencedColumns: ["id"]
          },
        ]
      }
      huespedes: {
        Row: {
          correo: string | null
          created_at: string
          direccion: string | null
          dni: string
          id: string
          nacionalidad: string | null
          nombre: string
          telefono: string | null
          updated_at: string
        }
        Insert: {
          correo?: string | null
          created_at?: string
          direccion?: string | null
          dni: string
          id?: string
          nacionalidad?: string | null
          nombre: string
          telefono?: string | null
          updated_at?: string
        }
        Update: {
          correo?: string | null
          created_at?: string
          direccion?: string | null
          dni?: string
          id?: string
          nacionalidad?: string | null
          nombre?: string
          telefono?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      impresoras: {
        Row: {
          activa: boolean
          agrupar_articulos: boolean
          ancho_papel: Database["public"]["Enums"]["printer_paper_width"]
          auto_imprimir: boolean
          comando_corte: string
          created_at: string
          es_principal: boolean
          id: string
          imprimir_pedidos: boolean
          imprimir_recibos: boolean
          interfaz: Database["public"]["Enums"]["printer_interface"]
          ip: string | null
          nombre: string
          puerto: number
          sede_id: string | null
          soporta_gaveta: boolean
          ultima_prueba: string | null
          ultimo_error: string | null
          ultimo_estado: string | null
          updated_at: string
        }
        Insert: {
          activa?: boolean
          agrupar_articulos?: boolean
          ancho_papel?: Database["public"]["Enums"]["printer_paper_width"]
          auto_imprimir?: boolean
          comando_corte?: string
          created_at?: string
          es_principal?: boolean
          id?: string
          imprimir_pedidos?: boolean
          imprimir_recibos?: boolean
          interfaz?: Database["public"]["Enums"]["printer_interface"]
          ip?: string | null
          nombre: string
          puerto?: number
          sede_id?: string | null
          soporta_gaveta?: boolean
          ultima_prueba?: string | null
          ultimo_error?: string | null
          ultimo_estado?: string | null
          updated_at?: string
        }
        Update: {
          activa?: boolean
          agrupar_articulos?: boolean
          ancho_papel?: Database["public"]["Enums"]["printer_paper_width"]
          auto_imprimir?: boolean
          comando_corte?: string
          created_at?: string
          es_principal?: boolean
          id?: string
          imprimir_pedidos?: boolean
          imprimir_recibos?: boolean
          interfaz?: Database["public"]["Enums"]["printer_interface"]
          ip?: string | null
          nombre?: string
          puerto?: number
          sede_id?: string | null
          soporta_gaveta?: boolean
          ultima_prueba?: string | null
          ultimo_error?: string | null
          ultimo_estado?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "impresoras_sede_id_fkey"
            columns: ["sede_id"]
            isOneToOne: false
            referencedRelation: "sedes"
            referencedColumns: ["id"]
          },
        ]
      }
      insumos: {
        Row: {
          activo: boolean
          created_at: string
          id: string
          nombre: string
          sede_id: string
          stock_actual: number
          stock_minimo: number
          unidad_medida: string
          updated_at: string
        }
        Insert: {
          activo?: boolean
          created_at?: string
          id?: string
          nombre: string
          sede_id: string
          stock_actual?: number
          stock_minimo?: number
          unidad_medida?: string
          updated_at?: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          id?: string
          nombre?: string
          sede_id?: string
          stock_actual?: number
          stock_minimo?: number
          unidad_medida?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "insumos_sede_id_fkey"
            columns: ["sede_id"]
            isOneToOne: false
            referencedRelation: "sedes"
            referencedColumns: ["id"]
          },
        ]
      }
      insumos_movimientos: {
        Row: {
          cantidad: number
          created_at: string
          habitacion_id: string | null
          id: string
          insumo_id: string
          motivo: string | null
          sede_id: string
          stock_resultante: number
          tipo: string
          usuario_id: string | null
        }
        Insert: {
          cantidad: number
          created_at?: string
          habitacion_id?: string | null
          id?: string
          insumo_id: string
          motivo?: string | null
          sede_id: string
          stock_resultante: number
          tipo: string
          usuario_id?: string | null
        }
        Update: {
          cantidad?: number
          created_at?: string
          habitacion_id?: string | null
          id?: string
          insumo_id?: string
          motivo?: string | null
          sede_id?: string
          stock_resultante?: number
          tipo?: string
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "insumos_movimientos_habitacion_id_fkey"
            columns: ["habitacion_id"]
            isOneToOne: false
            referencedRelation: "habitaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "insumos_movimientos_insumo_id_fkey"
            columns: ["insumo_id"]
            isOneToOne: false
            referencedRelation: "insumos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "insumos_movimientos_sede_id_fkey"
            columns: ["sede_id"]
            isOneToOne: false
            referencedRelation: "sedes"
            referencedColumns: ["id"]
          },
        ]
      }
      inventario_movimientos: {
        Row: {
          cantidad: number
          created_at: string
          id: string
          observaciones: string | null
          producto_id: string
          tipo: Database["public"]["Enums"]["movimiento_tipo"]
          usuario_id: string | null
        }
        Insert: {
          cantidad: number
          created_at?: string
          id?: string
          observaciones?: string | null
          producto_id: string
          tipo: Database["public"]["Enums"]["movimiento_tipo"]
          usuario_id?: string | null
        }
        Update: {
          cantidad?: number
          created_at?: string
          id?: string
          observaciones?: string | null
          producto_id?: string
          tipo?: Database["public"]["Enums"]["movimiento_tipo"]
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventario_movimientos_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
        ]
      }
      limpiezas: {
        Row: {
          created_at: string
          estado: Database["public"]["Enums"]["limpieza_estado"]
          habitacion_id: string
          hora_fin: string | null
          hora_inicio: string | null
          id: string
          observaciones: string | null
          responsable_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          estado?: Database["public"]["Enums"]["limpieza_estado"]
          habitacion_id: string
          hora_fin?: string | null
          hora_inicio?: string | null
          id?: string
          observaciones?: string | null
          responsable_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          estado?: Database["public"]["Enums"]["limpieza_estado"]
          habitacion_id?: string
          hora_fin?: string | null
          hora_inicio?: string | null
          id?: string
          observaciones?: string | null
          responsable_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "limpiezas_habitacion_id_fkey"
            columns: ["habitacion_id"]
            isOneToOne: false
            referencedRelation: "habitaciones"
            referencedColumns: ["id"]
          },
        ]
      }
      mantenimientos: {
        Row: {
          created_at: string
          descripcion: string
          estado: Database["public"]["Enums"]["mantenimiento_estado"]
          fecha_fin: string | null
          fecha_inicio: string | null
          habitacion_id: string
          id: string
          responsable_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          descripcion: string
          estado?: Database["public"]["Enums"]["mantenimiento_estado"]
          fecha_fin?: string | null
          fecha_inicio?: string | null
          habitacion_id: string
          id?: string
          responsable_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          descripcion?: string
          estado?: Database["public"]["Enums"]["mantenimiento_estado"]
          fecha_fin?: string | null
          fecha_inicio?: string | null
          habitacion_id?: string
          id?: string
          responsable_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mantenimientos_habitacion_id_fkey"
            columns: ["habitacion_id"]
            isOneToOne: false
            referencedRelation: "habitaciones"
            referencedColumns: ["id"]
          },
        ]
      }
      modificador_opciones: {
        Row: {
          activo: boolean
          created_at: string
          horas: number | null
          id: string
          modificador_id: string
          nombre: string
          orden: number
          precio: number
        }
        Insert: {
          activo?: boolean
          created_at?: string
          horas?: number | null
          id?: string
          modificador_id: string
          nombre: string
          orden?: number
          precio?: number
        }
        Update: {
          activo?: boolean
          created_at?: string
          horas?: number | null
          id?: string
          modificador_id?: string
          nombre?: string
          orden?: number
          precio?: number
        }
        Relationships: [
          {
            foreignKeyName: "modificador_opciones_modificador_id_fkey"
            columns: ["modificador_id"]
            isOneToOne: false
            referencedRelation: "modificadores"
            referencedColumns: ["id"]
          },
        ]
      }
      modificadores: {
        Row: {
          activo: boolean
          created_at: string
          id: string
          nombre: string
          sede_id: string | null
          updated_at: string
        }
        Insert: {
          activo?: boolean
          created_at?: string
          id?: string
          nombre: string
          sede_id?: string | null
          updated_at?: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          id?: string
          nombre?: string
          sede_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "modificadores_sede_id_fkey"
            columns: ["sede_id"]
            isOneToOne: false
            referencedRelation: "sedes"
            referencedColumns: ["id"]
          },
        ]
      }
      pagos: {
        Row: {
          anulado: boolean
          created_at: string
          estadia_id: string | null
          id: string
          metodo_pago: string
          monto: number
          referencia: string | null
          sede_id: string
          turno_id: string | null
          usuario_id: string | null
          venta_id: string | null
        }
        Insert: {
          anulado?: boolean
          created_at?: string
          estadia_id?: string | null
          id?: string
          metodo_pago: string
          monto: number
          referencia?: string | null
          sede_id: string
          turno_id?: string | null
          usuario_id?: string | null
          venta_id?: string | null
        }
        Update: {
          anulado?: boolean
          created_at?: string
          estadia_id?: string | null
          id?: string
          metodo_pago?: string
          monto?: number
          referencia?: string | null
          sede_id?: string
          turno_id?: string | null
          usuario_id?: string | null
          venta_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pagos_estadia_id_fkey"
            columns: ["estadia_id"]
            isOneToOne: false
            referencedRelation: "estadias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_sede_id_fkey"
            columns: ["sede_id"]
            isOneToOne: false
            referencedRelation: "sedes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_turno_id_fkey"
            columns: ["turno_id"]
            isOneToOne: false
            referencedRelation: "caja_turnos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_venta_id_fkey"
            columns: ["venta_id"]
            isOneToOne: false
            referencedRelation: "ventas"
            referencedColumns: ["id"]
          },
        ]
      }
      planes: {
        Row: {
          activo: boolean
          created_at: string
          horas: number
          id: string
          nombre: string
          precio: number
          sede_id: string | null
          updated_at: string
        }
        Insert: {
          activo?: boolean
          created_at?: string
          horas: number
          id?: string
          nombre: string
          precio: number
          sede_id?: string | null
          updated_at?: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          horas?: number
          id?: string
          nombre?: string
          precio?: number
          sede_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "planes_sede_id_fkey"
            columns: ["sede_id"]
            isOneToOne: false
            referencedRelation: "sedes"
            referencedColumns: ["id"]
          },
        ]
      }
      productos: {
        Row: {
          activo: boolean
          categoria: Database["public"]["Enums"]["producto_categoria"]
          created_at: string
          id: string
          nombre: string
          precio: number
          sede_id: string
          stock: number
          updated_at: string
        }
        Insert: {
          activo?: boolean
          categoria?: Database["public"]["Enums"]["producto_categoria"]
          created_at?: string
          id?: string
          nombre: string
          precio?: number
          sede_id: string
          stock?: number
          updated_at?: string
        }
        Update: {
          activo?: boolean
          categoria?: Database["public"]["Enums"]["producto_categoria"]
          created_at?: string
          id?: string
          nombre?: string
          precio?: number
          sede_id?: string
          stock?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "productos_sede_id_fkey"
            columns: ["sede_id"]
            isOneToOne: false
            referencedRelation: "sedes"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          activo: boolean
          correo: string | null
          created_at: string
          id: string
          nombre: string
          onboarding_completo: boolean
          sede_id: string | null
          telefono: string | null
          tipo_negocio: string | null
          updated_at: string
        }
        Insert: {
          activo?: boolean
          correo?: string | null
          created_at?: string
          id: string
          nombre?: string
          onboarding_completo?: boolean
          sede_id?: string | null
          telefono?: string | null
          tipo_negocio?: string | null
          updated_at?: string
        }
        Update: {
          activo?: boolean
          correo?: string | null
          created_at?: string
          id?: string
          nombre?: string
          onboarding_completo?: boolean
          sede_id?: string | null
          telefono?: string | null
          tipo_negocio?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_sede_id_fkey"
            columns: ["sede_id"]
            isOneToOne: false
            referencedRelation: "sedes"
            referencedColumns: ["id"]
          },
        ]
      }
      receta_limpieza_habitacion: {
        Row: {
          cantidad_a_descontar: number
          created_at: string
          id: string
          insumo_id: string
          sede_id: string
          tipo_habitacion: string
          updated_at: string
        }
        Insert: {
          cantidad_a_descontar: number
          created_at?: string
          id?: string
          insumo_id: string
          sede_id: string
          tipo_habitacion: string
          updated_at?: string
        }
        Update: {
          cantidad_a_descontar?: number
          created_at?: string
          id?: string
          insumo_id?: string
          sede_id?: string
          tipo_habitacion?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "receta_limpieza_habitacion_insumo_id_fkey"
            columns: ["insumo_id"]
            isOneToOne: false
            referencedRelation: "insumos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receta_limpieza_habitacion_sede_id_fkey"
            columns: ["sede_id"]
            isOneToOne: false
            referencedRelation: "sedes"
            referencedColumns: ["id"]
          },
        ]
      }
      reservas: {
        Row: {
          cliente_dni: string | null
          cliente_nombre: string | null
          cliente_telefono: string | null
          created_at: string
          estado: Database["public"]["Enums"]["reserva_estado"]
          fecha: string
          habitacion_id: string | null
          hora: string
          huesped_id: string | null
          id: string
          modificador_opcion_id: string | null
          observaciones: string | null
          origen: string
          sede_id: string
          updated_at: string
          usuario_id: string | null
        }
        Insert: {
          cliente_dni?: string | null
          cliente_nombre?: string | null
          cliente_telefono?: string | null
          created_at?: string
          estado?: Database["public"]["Enums"]["reserva_estado"]
          fecha: string
          habitacion_id?: string | null
          hora: string
          huesped_id?: string | null
          id?: string
          modificador_opcion_id?: string | null
          observaciones?: string | null
          origen?: string
          sede_id: string
          updated_at?: string
          usuario_id?: string | null
        }
        Update: {
          cliente_dni?: string | null
          cliente_nombre?: string | null
          cliente_telefono?: string | null
          created_at?: string
          estado?: Database["public"]["Enums"]["reserva_estado"]
          fecha?: string
          habitacion_id?: string | null
          hora?: string
          huesped_id?: string | null
          id?: string
          modificador_opcion_id?: string | null
          observaciones?: string | null
          origen?: string
          sede_id?: string
          updated_at?: string
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reservas_habitacion_id_fkey"
            columns: ["habitacion_id"]
            isOneToOne: false
            referencedRelation: "habitaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservas_huesped_id_fkey"
            columns: ["huesped_id"]
            isOneToOne: false
            referencedRelation: "huespedes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservas_modificador_opcion_id_fkey"
            columns: ["modificador_opcion_id"]
            isOneToOne: false
            referencedRelation: "modificador_opciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservas_sede_id_fkey"
            columns: ["sede_id"]
            isOneToOne: false
            referencedRelation: "sedes"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permisos: {
        Row: {
          accion: string
          created_at: string
          modulo: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Insert: {
          accion: string
          created_at?: string
          modulo: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          accion?: string
          created_at?: string
          modulo?: string
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: []
      }
      sedes: {
        Row: {
          activo: boolean
          created_at: string
          direccion: string | null
          id: string
          nombre: string
          portal_activo: boolean
          portal_mensaje: string | null
          ruc: string | null
          slug: string | null
          telefono: string | null
          tipo_negocio: string
          updated_at: string
        }
        Insert: {
          activo?: boolean
          created_at?: string
          direccion?: string | null
          id?: string
          nombre: string
          portal_activo?: boolean
          portal_mensaje?: string | null
          ruc?: string | null
          slug?: string | null
          telefono?: string | null
          tipo_negocio?: string
          updated_at?: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          direccion?: string | null
          id?: string
          nombre?: string
          portal_activo?: boolean
          portal_mensaje?: string | null
          ruc?: string | null
          slug?: string | null
          telefono?: string | null
          tipo_negocio?: string
          updated_at?: string
        }
        Relationships: []
      }
      tarifas: {
        Row: {
          created_at: string
          id: string
          plan_id: string
          precio: number
          tipo: Database["public"]["Enums"]["habitacion_tipo"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          plan_id: string
          precio?: number
          tipo: Database["public"]["Enums"]["habitacion_tipo"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          plan_id?: string
          precio?: number
          tipo?: Database["public"]["Enums"]["habitacion_tipo"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tarifas_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "planes"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          sede_id: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          sede_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          sede_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_sede_id_fkey"
            columns: ["sede_id"]
            isOneToOne: false
            referencedRelation: "sedes"
            referencedColumns: ["id"]
          },
        ]
      }
      ventas: {
        Row: {
          anulado_en: string | null
          anulado_por: string | null
          cliente_dni: string | null
          cliente_nombre: string | null
          cliente_telefono: string | null
          created_at: string
          descuento: number
          estadia_id: string | null
          estado: string
          fecha: string
          id: string
          metodo_pago: Database["public"]["Enums"]["metodo_pago"]
          motivo_anulacion: string | null
          notas: string | null
          origen: string
          sede_id: string
          total: number
          usuario_id: string | null
        }
        Insert: {
          anulado_en?: string | null
          anulado_por?: string | null
          cliente_dni?: string | null
          cliente_nombre?: string | null
          cliente_telefono?: string | null
          created_at?: string
          descuento?: number
          estadia_id?: string | null
          estado?: string
          fecha?: string
          id?: string
          metodo_pago?: Database["public"]["Enums"]["metodo_pago"]
          motivo_anulacion?: string | null
          notas?: string | null
          origen?: string
          sede_id: string
          total?: number
          usuario_id?: string | null
        }
        Update: {
          anulado_en?: string | null
          anulado_por?: string | null
          cliente_dni?: string | null
          cliente_nombre?: string | null
          cliente_telefono?: string | null
          created_at?: string
          descuento?: number
          estadia_id?: string | null
          estado?: string
          fecha?: string
          id?: string
          metodo_pago?: Database["public"]["Enums"]["metodo_pago"]
          motivo_anulacion?: string | null
          notas?: string | null
          origen?: string
          sede_id?: string
          total?: number
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ventas_estadia_id_fkey"
            columns: ["estadia_id"]
            isOneToOne: false
            referencedRelation: "estadias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ventas_sede_id_fkey"
            columns: ["sede_id"]
            isOneToOne: false
            referencedRelation: "sedes"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      crear_pedido_publico: {
        Args: {
          _cliente_nombre: string
          _cliente_telefono: string
          _items: Json
          _notas: string
          _slug: string
        }
        Returns: string
      }
      crear_prereserva_publica: {
        Args: {
          _cliente_dni: string
          _cliente_nombre: string
          _cliente_telefono: string
          _habitacion_id: string
          _modificador_opcion_id: string
          _notas: string
          _slug: string
        }
        Returns: string
      }
      descontar_insumos_limpieza: {
        Args: { _habitacion_id: string }
        Returns: Json
      }
      get_landing_stats: { Args: never; Returns: Json }
      get_portal_sede: { Args: { _slug: string }; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      is_super_admin: { Args: { _user_id: string }; Returns: boolean }
      user_can: {
        Args: { _accion: string; _modulo: string; _user_id: string }
        Returns: boolean
      }
      user_has_any_sede: { Args: { _user_id: string }; Returns: boolean }
      user_has_sede: {
        Args: { _sede_id: string; _user_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "super_admin" | "admin" | "supervisor" | "recepcionista"
      caja_tipo: "apertura" | "cierre" | "ingreso" | "egreso"
      caja_turno_estado: "abierto" | "cerrado"
      estadia_estado: "activa" | "finalizada" | "cancelada"
      habitacion_estado:
        | "libre"
        | "ocupada"
        | "reservada"
        | "limpieza"
        | "mantenimiento"
      habitacion_tipo: "simple" | "matrimonial" | "doble_cama" | "suite"
      limpieza_estado: "pendiente" | "en_proceso" | "finalizada"
      mantenimiento_estado: "pendiente" | "en_proceso" | "finalizado"
      metodo_pago: "efectivo" | "yape" | "plin" | "tarjeta" | "transferencia"
      movimiento_tipo: "entrada" | "salida" | "ajuste"
      printer_interface: "ethernet" | "bluetooth" | "usb" | "navegador"
      printer_paper_width: "80" | "58"
      producto_categoria: "bebidas" | "snacks" | "aseo" | "extras"
      reserva_estado: "pendiente" | "confirmada" | "cancelada" | "completada"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["super_admin", "admin", "supervisor", "recepcionista"],
      caja_tipo: ["apertura", "cierre", "ingreso", "egreso"],
      caja_turno_estado: ["abierto", "cerrado"],
      estadia_estado: ["activa", "finalizada", "cancelada"],
      habitacion_estado: [
        "libre",
        "ocupada",
        "reservada",
        "limpieza",
        "mantenimiento",
      ],
      habitacion_tipo: ["simple", "matrimonial", "doble_cama", "suite"],
      limpieza_estado: ["pendiente", "en_proceso", "finalizada"],
      mantenimiento_estado: ["pendiente", "en_proceso", "finalizado"],
      metodo_pago: ["efectivo", "yape", "plin", "tarjeta", "transferencia"],
      movimiento_tipo: ["entrada", "salida", "ajuste"],
      printer_interface: ["ethernet", "bluetooth", "usb", "navegador"],
      printer_paper_width: ["80", "58"],
      producto_categoria: ["bebidas", "snacks", "aseo", "extras"],
      reserva_estado: ["pendiente", "confirmada", "cancelada", "completada"],
    },
  },
} as const
