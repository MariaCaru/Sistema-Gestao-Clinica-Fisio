import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_authenticated/teste-conexao")({
  component: TesteConexao,
});

interface SupabaseError {
  message: string;
  code?: string;
  details?: string;
  hint?: string;
}

const errorTips: Record<string, string> = {
  "42501": "O usuário atual não tem permissão. Verifique as políticas RLS da tabela.",
  "42P01": "A tabela não existe no schema público. Verifique o nome e o schema.",
  PGRST301: "A tabela não foi encontrada pelo PostgREST. Verifique se ela está exposta na API.",
  "": "Verifique se a URL e a chave anon estão corretas no painel de Secrets.",
};

function getTip(code?: string): string {
  if (code && errorTips[code]) return errorTips[code];
  return errorTips[""];
}

function TesteConexao() {
  const [status, setStatus] = useState<"loading" | "ok" | "empty" | "error">("loading");
  const [count, setCount] = useState(0);
  const [error, setError] = useState<SupabaseError | null>(null);
  const envUrl = import.meta.env.SUPABASE_URL || import.meta.env.VITE_SUPABASE_URL || "(não definida)";

  useEffect(() => {
    supabase.from("units").select("*").then(({ data, error: err }) => {
      if (err) {
        setStatus("error");
        setError({
          message: err.message,
          code: (err as any).code ?? "",
          details: (err as any).details ?? "",
          hint: (err as any).hint ?? "",
        });
      } else if (!data || data.length === 0) {
        setStatus("empty");
      } else {
        setStatus("ok");
        setCount(data.length);
      }
    });
  }, []);

  return (
    <div className="p-8 max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Teste de Conexão</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium text-muted-foreground">Variáveis de Ambiente</CardTitle>
        </CardHeader>
        <CardContent>
          <code className="text-xs bg-muted px-2 py-1 rounded break-all">{envUrl}</code>
        </CardContent>
      </Card>

      {status === "loading" && <p className="text-muted-foreground">Carregando...</p>}

      {status === "ok" && (
        <Alert className="border-green-500/50 bg-green-500/10">
          <AlertTitle className="text-green-600">✅ Conexão OK</AlertTitle>
          <AlertDescription className="text-green-600">
            Unidades encontradas: <strong>{count}</strong>
          </AlertDescription>
        </Alert>
      )}

      {status === "empty" && (
        <Alert className="border-yellow-500/50 bg-yellow-500/10">
          <AlertTitle className="text-yellow-600">⚠️ Conexão OK — sem dados</AlertTitle>
          <AlertDescription className="text-yellow-600">
            Nenhuma unidade encontrada. Verifique se existem registros e se as políticas RLS permitem leitura.
          </AlertDescription>
        </Alert>
      )}

      {status === "error" && error && (
        <div className="space-y-4">
          <Alert variant="destructive">
            <AlertTitle>❌ Erro na consulta</AlertTitle>
            <AlertDescription>{error.message}</AlertDescription>
          </Alert>

          <Card>
            <CardContent className="pt-6 space-y-3 text-sm">
              <div className="flex items-center gap-2">
                <span className="font-medium text-muted-foreground w-20 shrink-0">Código:</span>
                {error.code ? (
                  <Badge variant="outline" className="font-mono">{error.code}</Badge>
                ) : (
                  <span className="text-muted-foreground italic">não informado</span>
                )}
              </div>
              {error.details && (
                <div className="flex items-start gap-2">
                  <span className="font-medium text-muted-foreground w-20 shrink-0">Detalhes:</span>
                  <span>{error.details}</span>
                </div>
              )}
              {error.hint && (
                <div className="flex items-start gap-2">
                  <span className="font-medium text-muted-foreground w-20 shrink-0">Hint:</span>
                  <span>{error.hint}</span>
                </div>
              )}
              <div className="flex items-start gap-2 pt-2 border-t">
                <span className="font-medium text-muted-foreground w-20 shrink-0">💡 Dica:</span>
                <span>{getTip(error.code)}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
