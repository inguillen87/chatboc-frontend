import React, { useId, useState } from "react";
import { MenuConfig, AnyMenuItem, MenuItemType } from "@/types/TenantConfig";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Plus, Trash2, Edit2, ChevronRight } from "lucide-react";

interface MenuBuilderProps {
  value: MenuConfig;
  onChange: (value: MenuConfig) => void;
}

/** What each kind of option is called on screen. The stored value does not change. */
const TIPOS: Record<MenuItemType, string> = {
  submenu: "Submenú",
  ticket_category: "Categoría de reclamo",
  link: "Enlace",
  action: "Acción",
};

const nombreDelTipo = (tipo: string) => TIPOS[tipo as MenuItemType] ?? tipo;

const MenuItemEditor: React.FC<{
  item: AnyMenuItem;
  esNueva?: boolean;
  onSave: (item: AnyMenuItem) => void;
  onCancel: () => void;
}> = ({ item, esNueva = false, onSave, onCancel }) => {
  const [editedItem, setEditedItem] = useState<AnyMenuItem>({ ...item });
  const id = useId();

  const handleChange = (field: string, val: unknown) => {
    setEditedItem((prev) => ({ ...prev, [field]: val }) as AnyMenuItem);
  };

  const sinNombre = !editedItem.label.trim();

  return (
    <form
      className="space-y-3 rounded-md border bg-muted/20 p-4"
      aria-label={esNueva ? "Nueva opción del menú" : `Editar la opción ${item.label}`}
      onSubmit={(event) => {
        event.preventDefault();
        if (!sinNombre) onSave({ ...editedItem, label: editedItem.label.trim() });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-nombre`}>Nombre de la opción</Label>
          <Input
            id={`${id}-nombre`}
            value={editedItem.label}
            autoFocus
            required
            onChange={(e) => handleChange("label", e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-id`}>Identificador</Label>
          <Input
            id={`${id}-id`}
            value={editedItem.id}
            aria-describedby={`${id}-id-ayuda`}
            onChange={(e) => handleChange("id", e.target.value)}
          />
          <p id={`${id}-id-ayuda`} className="text-xs text-muted-foreground">
            Lo usa el sistema. Si la opción ya abre un submenú, no lo cambies.
          </p>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-descripcion`}>Descripción (opcional)</Label>
        <Input
          id={`${id}-descripcion`}
          value={editedItem.description || ""}
          onChange={(e) => handleChange("description", e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-tipo`}>Qué hace al elegirla</Label>
        <Select
          value={editedItem.type}
          onValueChange={(val) => handleChange("type", val)}
        >
          <SelectTrigger id={`${id}-tipo`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="submenu">Abre un submenú</SelectItem>
            <SelectItem value="ticket_category">Inicia un reclamo de una categoría</SelectItem>
            <SelectItem value="link">Abre un enlace</SelectItem>
            <SelectItem value="action">Ejecuta una acción</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {editedItem.type === "ticket_category" && (
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-categoria`}>Categoría de reclamo (identificador)</Label>
          <Input
            id={`${id}-categoria`}
            value={(editedItem as { ticket_category?: string }).ticket_category || ""}
            onChange={(e) => handleChange("ticket_category", e.target.value)}
          />
        </div>
      )}
      {editedItem.type === "link" && (
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-enlace`}>Dirección del enlace</Label>
          <Input
            id={`${id}-enlace`}
            inputMode="url"
            placeholder="https://"
            value={(editedItem as { url?: string }).url || ""}
            onChange={(e) => handleChange("url", e.target.value)}
          />
        </div>
      )}
      {editedItem.type === "action" && (
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-accion`}>Nombre de la acción</Label>
          <Input
            id={`${id}-accion`}
            value={(editedItem as { action?: string }).action || ""}
            onChange={(e) => handleChange("action", e.target.value)}
          />
        </div>
      )}

      <div className="mt-2 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" className="min-h-11 sm:min-h-9" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" className="min-h-11 sm:min-h-9" disabled={sinNombre}>
          {esNueva ? "Agregar opción" : "Guardar"}
        </Button>
      </div>
    </form>
  );
};

const MenuList: React.FC<{
  items: AnyMenuItem[];
  onUpdate: (items: AnyMenuItem[]) => void;
  onEditSubmenu?: (itemId: string) => void;
  level?: number;
}> = ({ items, onUpdate, onEditSubmenu, level = 0 }) => {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [porBorrar, setPorBorrar] = useState<number | null>(null);
  // A new option lives here until it is saved: cancelling leaves nothing behind in the menu.
  const [nueva, setNueva] = useState<AnyMenuItem | null>(null);

  const handleDelete = (index: number) => {
    const newItems = [...items];
    newItems.splice(index, 1);
    onUpdate(newItems);
    setPorBorrar(null);
  };

  const handleSaveItem = (index: number, newItem: AnyMenuItem) => {
    const newItems = [...items];
    newItems[index] = newItem;
    onUpdate(newItems);
    setEditingIndex(null);
  };

  const handleAddItem = () => {
    setEditingIndex(null);
    setPorBorrar(null);
    setNueva({ id: `item_${Date.now()}`, label: "", type: "link", url: "" });
  };

  return (
    <div className={`space-y-2 ${level > 0 ? "ml-4 border-l pl-4" : ""}`}>
      {items.length === 0 && !nueva ? (
        <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
          Este menú todavía no tiene opciones.
        </p>
      ) : null}
      <ul className="space-y-2">
        {items.map((item, index) => (
          <li key={item.id || index}>
            {editingIndex === index ? (
              <MenuItemEditor
                item={item}
                onSave={(newItem) => handleSaveItem(index, newItem)}
                onCancel={() => setEditingIndex(null)}
              />
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 hover:bg-muted/50">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="break-words text-sm font-medium">{item.label}</span>
                  <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                    {nombreDelTipo(item.type)}
                  </span>
                </div>
                {porBorrar === index ? (
                  <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`Borrar la opción ${item.label}`}>
                    <span className="text-sm">¿Borrar esta opción?</span>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      className="min-h-11 sm:min-h-9"
                      autoFocus
                      onClick={() => handleDelete(index)}
                    >
                      Sí, borrar
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-11 sm:min-h-9"
                      onClick={() => setPorBorrar(null)}
                    >
                      No
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1">
                    {item.type === "submenu" && onEditSubmenu && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="min-h-11 gap-1 sm:min-h-9"
                        onClick={() => onEditSubmenu(item.id)}
                      >
                        Ver opciones <ChevronRight size={14} aria-hidden="true" />
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 sm:h-9 sm:w-9"
                      aria-label={`Editar la opción ${item.label}`}
                      onClick={() => {
                        setNueva(null);
                        setPorBorrar(null);
                        setEditingIndex(index);
                      }}
                    >
                      <Edit2 size={16} aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 text-destructive hover:text-destructive sm:h-9 sm:w-9"
                      aria-label={`Borrar la opción ${item.label}`}
                      onClick={() => {
                        setEditingIndex(null);
                        setPorBorrar(index);
                      }}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </Button>
                  </div>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {nueva ? (
        <MenuItemEditor
          item={nueva}
          esNueva
          onSave={(newItem) => {
            onUpdate([...items, newItem]);
            setNueva(null);
          }}
          onCancel={() => setNueva(null)}
        />
      ) : (
        <Button
          type="button"
          variant="outline"
          className="min-h-11 w-full border-dashed"
          onClick={handleAddItem}
        >
          <Plus size={14} className="mr-2" aria-hidden="true" /> Agregar opción
        </Button>
      )}
    </div>
  );
};

const MenuBuilder: React.FC<MenuBuilderProps> = ({ value, onChange }) => {
  const [activeSubmenuId, setActiveSubmenuId] = useState<string | null>(null);

  const handleMainMenuUpdate = (newItems: AnyMenuItem[]) => {
    onChange({ ...value, main_menu: newItems });
  };

  const handleSubmenuUpdate = (submenuId: string, newItems: AnyMenuItem[]) => {
    onChange({
      ...value,
      submenus: {
        ...value.submenus,
        [submenuId]: newItems,
      },
    });
  };

  // Breadcrumb navigation logic
  const activeSubmenuLabel = activeSubmenuId
    ? value.main_menu.find((i) => i.id === activeSubmenuId)?.label ||
      (Object.values(value.submenus) as AnyMenuItem[][])
        .flat()
        .find((i) => i.id === activeSubmenuId)?.label ||
      activeSubmenuId
    : null;

  return (
    <Card className="w-full">
      <CardHeader className="mb-3 border-b pb-3">
        <CardTitle level={2} className="text-lg">
          <nav aria-label="Menú que estás editando" className="flex flex-wrap items-center gap-2">
            {activeSubmenuId ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-11 text-muted-foreground sm:min-h-9"
                  onClick={() => setActiveSubmenuId(null)}
                >
                  Menú principal
                </Button>
                <ChevronRight size={16} className="text-muted-foreground" aria-hidden="true" />
                <span className="font-bold" aria-current="page">{activeSubmenuLabel}</span>
              </>
            ) : (
              <span className="px-3 font-bold" aria-current="page">Menú principal</span>
            )}
          </nav>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {!activeSubmenuId ? (
          <MenuList
            items={value.main_menu}
            onUpdate={handleMainMenuUpdate}
            onEditSubmenu={setActiveSubmenuId}
          />
        ) : (
          <MenuList
            key={activeSubmenuId}
            items={value.submenus[activeSubmenuId] || []}
            onUpdate={(items) => handleSubmenuUpdate(activeSubmenuId, items)}
            onEditSubmenu={setActiveSubmenuId} // Allow nested submenus if needed
          />
        )}
      </CardContent>
    </Card>
  );
};

export default MenuBuilder;
