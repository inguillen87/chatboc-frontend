import React, { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { apiClient } from "@/api/client";
import type { TenantCatalog, CatalogColumn, CatalogRow } from "@/types/catalog";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { plano } from '@/utils/buscar';
import { ZonaDesplazable } from '@/components/ui/zona-desplazable';

const normalizeColumns = (catalog: TenantCatalog | null): CatalogColumn[] => {
  return catalog?.columns ?? [];
};

const normalizeRows = (catalog: TenantCatalog | null): CatalogRow[] => {
  return catalog?.rows ?? [];
};

const PublicCatalogPage: React.FC = () => {
  const { tenant } = useParams<{ tenant: string }>();
  const [catalog, setCatalog] = useState<TenantCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchCatalog = async () => {
      if (!tenant) return;
      setLoading(true);
      setError(null);
      try {
        const data = await apiClient.publicGetCatalog(tenant);
        setCatalog(data);
      } catch (err: any) {
        console.error("Failed to load public catalog", err);
        setError(err?.message ?? null);
      } finally {
        setLoading(false);
      }
    };
    fetchCatalog();
  }, [tenant]);

  const columns = normalizeColumns(catalog);
  const rows = normalizeRows(catalog);
  const metadata = catalog?.metadata ?? null;
  const links = catalog?.links ?? null;

  const filteredRows = useMemo(() => {
    if (!search) return rows;
    const normalized = plano(search).trim();
    return rows.filter((row) =>
      columns.some((column) => {
        const value = row.cells?.[column.key];
        return plano(value).includes(normalized);
      }),
    );
  }, [columns, rows, search]);

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-10">
        <Card>
          <CardContent className="p-6">
            <div className="h-5 w-40 animate-pulse rounded bg-muted" />
            <div className="mt-4 h-24 animate-pulse rounded-lg bg-muted/60" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto px-4 py-10">
        <Card>
          <CardContent className="space-y-4 p-6">
            <CardTitle>Catálogo no disponible</CardTitle>
            <CardDescription className="text-base">
              Podés seguir explorando la demo o volver a intentarlo más tarde.
            </CardDescription>
            <Button asChild>
              <a href="/demo">Ver demo</a>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const isEmptyResolution =
    catalog?.contract_version === "public.catalog_resolution.v1" ||
    catalog?.contract_version === "public.reserved_slug.v1" ||
    catalog?.contract_version === "public.catalog_resolution.local.v1";

  const isEmptyCatalog = columns.length === 0 && rows.length === 0;

  return (
    <div className="container mx-auto px-4 py-10 space-y-6">
      <Card>
        <CardContent className="p-6 space-y-4">
          {metadata?.banner_url && (
            <div className="overflow-hidden rounded-lg bg-muted">
              <img src={metadata.banner_url} alt={metadata?.title ?? ""} className="h-48 w-full object-cover" />
            </div>
          )}
          <div className="space-y-1">
            {metadata?.title && <CardTitle className="text-2xl">{metadata.title}</CardTitle>}
            {metadata?.description && (
              <CardDescription className="text-base text-muted-foreground">
                {metadata.description}
              </CardDescription>
            )}
          </div>
          {links?.download_url && links?.download_label && !isEmptyCatalog && (
            <Button asChild variant="outline">
              <a href={links.download_url} target="_blank" rel="noreferrer">
                {links.download_label}
              </a>
            </Button>
          )}
          {isEmptyCatalog && (
            <div className="rounded-lg border border-dashed bg-muted/20 p-6 text-sm text-muted-foreground">
              <p className="font-medium text-foreground">
                {isEmptyResolution ? "Este acceso pertenece a una experiencia pública." : "Todavía no hay productos publicados."}
              </p>
              <p className="mt-2">
                {isEmptyResolution
                  ? "Podés elegir una demo guiada y ver el recorrido completo."
                  : "Cuando el catálogo esté listo, va a aparecer en este espacio."}
              </p>
              {isEmptyResolution ? (
                <Button asChild className="mt-4">
                  <a href="/demo">Abrir demo</a>
                </Button>
              ) : null}
            </div>
          )}
        </CardContent>
      </Card>

      {(columns.length > 0 || rows.length > 0) && (
            <Card>
              <CardHeader>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  {metadata?.default_message && (
                    <CardTitle className="text-lg">{metadata.default_message}</CardTitle>
                  )}
                  {links?.search_placeholder && (
                    <Input aria-label={links.search_placeholder}
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      className="sm:max-w-xs"
                      placeholder={links.search_placeholder}
                    />
                  )}
                </div>
              </CardHeader>
          <CardContent>
            <ZonaDesplazable className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    {columns.map((column) => (
                      <th key={column.key} className="px-3 py-2 text-left font-semibold">
                        <span
                          className="inline-flex items-center gap-2"
                          style={column.color ? { color: column.color } : undefined}
                        >
                          {column.label}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((row) => (
                    <tr key={row.id} className="border-t">
                      {columns.map((column) => (
                        <td key={`${row.id}-${column.key}`} className="px-3 py-2">
                          {String(row.cells?.[column.key] ?? "")}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {filteredRows.length === 0 && (
                    <tr>
                      <td colSpan={Math.max(columns.length, 1)} className="px-3 py-6 text-center text-muted-foreground">
                        {metadata?.default_message}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </ZonaDesplazable>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default PublicCatalogPage;
