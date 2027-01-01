import React from 'react';
import { Loader2, CheckCircle2, Cog } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export interface ToolExecutionChipProps {
  toolName: string;
  status: 'running' | 'completed' | 'error';
}

const TOOL_DISPLAY_NAMES: Record<string, string> = {
  search_catalog: "Consultando catálogo",
  check_ticket_status: "Buscando reclamo",
  create_ticket: "Generando reporte",
  fetch_municipal_kb: "Revisando normativa",
  escalate_to_agent: "Contactando agente",
};

export const ToolExecutionChip: React.FC<ToolExecutionChipProps> = ({ toolName, status }) => {
  const displayName = TOOL_DISPLAY_NAMES[toolName] || `Ejecutando: ${toolName}`;

  return (
    <AnimatePresence mode="wait">
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-full mb-2 border
          ${status === 'running' ? 'bg-blue-50 text-blue-700 border-blue-100 dark:bg-blue-500/10 dark:border-blue-400/30 dark:text-blue-200' : ''}
          ${status === 'completed' ? 'bg-green-50 text-green-700 border-green-100 dark:bg-green-500/10 dark:border-green-400/30 dark:text-green-200' : ''}
          ${status === 'error' ? 'bg-red-50 text-red-700 border-red-100 dark:bg-red-500/10 dark:border-red-400/30 dark:text-red-200' : ''}
        `}
      >
        {status === 'running' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
        {status === 'completed' && <CheckCircle2 className="w-3.5 h-3.5" />}
        {status === 'error' && <Cog className="w-3.5 h-3.5 text-red-500" />}

        <span>{displayName}</span>
      </motion.div>
    </AnimatePresence>
  );
};
