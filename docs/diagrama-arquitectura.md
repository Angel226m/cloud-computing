# Diagrama de Arquitectura — Centro de Salud San Gabriel

**Grupo de recursos:** `sangabriel-rg-prod`  
**Región:** Brazil South (`brazilsouth`)  
**Suscripción:** Azure for Students  
**Entorno:** producción  
**Última verificación:** 11 de diciembre de 2026

## Resumen

Arquitectura PaaS para una API REST de pacientes, citas y atenciones. El frontend estático se sirve desde la misma App Service que la API. Los datos clínicos se persisten en Azure SQL Database. El storage de historias clínicas está provisionado con identidad administrada y RBAC, pero la API todavía no expone endpoints de archivos adjuntos. El despliegue se automatiza con GitHub Actions hacia Azure Container Registry y App Service.

## Inventario real de recursos

| Recurso | Tipo | SKU / configuración | Estado |
|---|---|---|---|
| `sangabriel-rg-prod` | Resource Group | Brazil South | Activo |
| `sangabriel-sql-srv` | SQL Server | Firewall: servicios de Azure | Activo |
| `sangabriel-db` | Azure SQL Database | Basic, 2 GB, PITR 7 días | Online |
| `sangabrielstorage` | Storage Account | StorageV2, Standard_LRS, TLS 1.2 | Activo |
| `historias-clinicas` | Blob container | Sin acceso público, soft delete 7 días | Vacío |
| `sangabriel-plan` | App Service Plan | B1 Linux, 1 worker | Activo |
| `sangabriel-api` | App Service | Contenedor Linux, AlwaysOn | Running |
| `sangabrielacr` | Container Registry | Basic, admin habilitado | Activo |
| `sangabriel-presupuesto-mensual` | Presupuesto | USD 40/mes, alertas 80 % y 100 % | Activo |

## Diagrama de arquitectura

```mermaid
flowchart TB
    subgraph USUARIOS["Usuarios"]
        NAV["Navegador<br/>médicos y personal administrativo"]
    end

    subgraph GH["GitHub"]
        REPO["Repositorio main<br/>health-center-cloud-azure"]
        ACT["GitHub Actions<br/>build + deploy"]
    end

    subgraph AZ["Azure · Azure for Students"]
        subgraph RG["sangabriel-rg-prod · Brazil South"]
            subgraph COMPUTE["Cómputo"]
                APP["sangabriel-api<br/>App Service Linux B1<br/>contenedor Node.js + frontend<br/>HTTPS · TLS 1.2 · HTTP/2<br/>AlwaysOn · health /api/health"]
            end

            subgraph DATA["Datos"]
                SQLDB["sangabriel-db<br/>Azure SQL Basic<br/>pacientes · citas · atenciones<br/>FK en cascada · PITR 7 días"]
                SQLSRV["sangabriel-sql-srv<br/>firewall: servicios de Azure"]
            end

            subgraph STORAGE["Almacenamiento"]
                ST["sangabrielstorage<br/>StorageV2 · Standard_LRS<br/>TLS 1.2 · sin acceso público"]
                CONT["historias-clinicas<br/>soft delete 7 días"]
            end

            subgraph IDENT["Identidad y permisos"]
                MI["Managed Identity<br/>de sangabriel-api"]
                RBAC["Storage Blob Data Contributor"]
            end

            ACR["sangabrielacr<br/>ACR Basic"]
            BUD["Presupuesto mensual<br/>USD 40 · alertas 80/100 %"]
        end
    end

    NAV -->|HTTPS| APP
    APP -->|"TDS 1433<br/>cadena de conexión"| SQLDB
    SQLDB --> SQLSRV
    APP -.->|"MI + RBAC preparados<br/>sin endpoints de archivos aún"| ST
    ST --> CONT
    MI --> RBAC
    RBAC --> ST
    REPO -->|push a main| ACT
    ACT -->|"docker push<br/>tag = commit SHA"| ACR
    ACT -->|"deploy de la imagen"| APP
    RG -.->|consumo| BUD

    classDef compute fill:#e1f5fe,stroke:#01579b,stroke-width:2px
    classDef data fill:#fff3e0,stroke:#e65100,stroke-width:2px
    classDef storage fill:#e8f5e9,stroke:#1b5e20,stroke-width:2px
    classDef ident fill:#f3e5f5,stroke:#4a148c,stroke-width:2px
    classDef ops fill:#eceff1,stroke:#37474f,stroke-width:2px
    class APP compute
    class SQLDB,SQLSRV data
    class ST,CONT storage
    class MI,RBAC ident
    class ACR,BUD ops
```

## Flujo de una petición

1. El navegador carga el frontend desde `https://sangabriel-api.azurewebsites.net`. La App Service redirige HTTP a HTTPS y exige TLS 1.2 o superior.
2. El frontend llama a la API en el mismo origen (`/api/...`), sin CORS adicional.
3. Express valida los datos y ejecuta consultas parametrizadas con `mssql` contra `sangabriel-db`.
4. SQL Server aplica las claves foráneas: al eliminar un paciente se eliminan sus citas y atenciones en cascada.
5. `/api/health` ejecuta `SELECT 1` contra SQL. App Service lo usa como health check y devuelve `503` si la base no responde.
6. Un push a `main` dispara GitHub Actions: construye la imagen con el SHA del commit, la publica en ACR y actualiza el contenedor de App Service.

## Modelo de datos

```mermaid
erDiagram
    PACIENTES ||--o{ CITAS : agenda
    CITAS ||--o{ ATENCIONES : genera

    PACIENTES {
        int id PK
        nvarchar nombre
        nvarchar dni UK
        date fechaNacimiento
        nvarchar telefono
        nvarchar email
        datetime2 creadoEn
    }
    CITAS {
        int id PK
        int pacienteId FK
        datetime2 fechaCita
        nvarchar motivo
        nvarchar medico
        nvarchar estado
        datetime2 creadoEn
    }
    ATENCIONES {
        int id PK
        int citaId FK
        nvarchar diagnostico
        nvarchar tratamiento
        nvarchar observaciones
        datetime2 fechaAtencion
    }
```

El esquema se crea de forma idempotente al arrancar la API (`src/db.js`), con `UNIQUE(dni)` e índices por paciente y fecha.

## Límites conocidos de esta arquitectura

- **Sin autenticación de usuarios:** la app y la API son públicas. No es apta para datos clínicos reales sin Entra ID/Easy Auth, roles y auditoría.
- **Sin autoscale:** App Service B1 no soporta escalado automático. Se verificó escalado manual de 1 a 2 workers y vuelta a 1.
- **Storage sin integración:** el contenedor y los permisos existen, pero no hay endpoints para subir o descargar historias clínicas.
- **Red pública:** SQL acepta conexiones de servicios de Azure mediante firewall; no hay private endpoint ni VNet integration.
- **ACR admin:** el pipeline usa usuario y contraseña del registro. La alternativa es federación OIDC.
- **Backups:** PITR de 7 días verificado en configuración; no se ejecutó una restauración completa para no crear una base adicional con costo.
