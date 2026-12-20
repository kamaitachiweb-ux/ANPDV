"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import {
  Check,
  Loader2,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCog,
  UserX,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatDate, getInitials, roleLabel } from "@/lib/format";
import type { Role, User } from "@/lib/types";
import { refreshUsers } from "@/lib/swr-helpers";
import { cn } from "@/lib/utils";

interface UserForm {
  name: string;
  email: string;
  password: string;
  role: Role;
  active: boolean;
}

const emptyForm: UserForm = {
  name: "",
  email: "",
  password: "",
  role: "VENDEDOR",
  active: true,
};

export default function UsersPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";

  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [form, setForm] = useState<UserForm>(emptyForm);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);

  const key = debounced
    ? `/users?active=all&pageSize=100&q=${encodeURIComponent(debounced)}`
    : "/users?active=all&pageSize=100";
  const { data, error, isLoading, mutate } = useSWR<User[]>(key, (path: string) =>
    api.get<User[]>(path),
  );

  if (!isAdmin) {
    return (
      <Card className="mx-auto mt-10 max-w-md p-8 text-center">
        <ShieldCheck className="mx-auto size-10 text-muted-foreground/50" />
        <h1 className="mt-3 text-lg font-bold">Acesso restrito</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Somente administradores podem gerenciar a equipe.
        </p>
      </Card>
    );
  }

  const users = data ?? [];

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setFormOpen(true);
  }

  function openEdit(target: User) {
    setEditing(target);
    setForm({
      name: target.name,
      email: target.email,
      password: "",
      role: target.role,
      active: target.active ?? true,
    });
    setFormOpen(true);
  }

  async function saveUser(event: React.FormEvent) {
    event.preventDefault();
    if (form.name.trim().length < 3) {
      toast.error("Informe o nome completo.");
      return;
    }
    if (!editing && form.password.length < 8) {
      toast.error("A senha inicial deve ter ao menos 8 caracteres.");
      return;
    }
    if (editing && form.password.length > 0 && form.password.length < 8) {
      toast.error("A nova senha deve ter ao menos 8 caracteres.");
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await api.patch(`/users/${editing.id}`, {
          name: form.name.trim(),
          role: form.role,
          active: form.active,
          ...(form.password ? { password: form.password } : {}),
        });
        toast.success("Usuário atualizado.");
      } else {
        await api.post("/users", {
          name: form.name.trim(),
          email: form.email.trim().toLowerCase(),
          password: form.password,
          role: form.role,
        });
        toast.success("Usuário criado. Ele já pode entrar com o próprio login.");
      }
      await Promise.all([mutate(), refreshUsers()]);
      setFormOpen(false);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Não foi possível salvar o usuário.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Equipe"
        description="Cada funcionário com o seu próprio login e nível de acesso."
        actions={
          <>
            <Button variant="outline" onClick={() => void mutate()}>
              <RefreshCw className="size-4" /> Atualizar
            </Button>
            <Button onClick={openCreate}>
              <Plus className="size-4" /> Novo usuário
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            role: "ADMIN",
            title: "Administrador",
            text: "Tudo: configurações, equipe, cancelamentos e todos os caixas.",
          },
          {
            role: "GERENTE",
            title: "Gerente",
            text: "Opera o PDV, vê todos os caixas, notas e pode cancelar vendas/compras.",
          },
          {
            role: "VENDEDOR",
            title: "Vendedor",
            text: "Abre e fecha o próprio caixa, vende e consulta as próprias vendas.",
          },
          {
            role: "ESTOQUE",
            title: "Estoquista",
            text: "Fornecedores, notas de compra, entradas, baixas e inventário.",
          },
        ].map((item) => (
          <div key={item.role} className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center gap-2">
              <UserCog className="size-4 text-emerald-600" />
              <p className="text-sm font-semibold">{item.title}</p>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.text}</p>
          </div>
        ))}
      </div>

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle>Usuários da empresa</CardTitle>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar por nome ou e-mail"
              className="w-64 pl-9"
            />
          </div>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {error instanceof ApiError ? (
            <div className="px-5 pb-5 text-sm text-red-600">{error.message}</div>
          ) : null}
          {isLoading ? (
            <div className="flex items-center gap-2 px-5 py-10 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Carregando equipe...
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Usuário</TableHead>
                  <TableHead>E-mail</TableHead>
                  <TableHead>Cargo</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Desde</TableHead>
                  <TableHead className="pr-5 text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((member) => (
                  <TableRow key={member.id}>
                    <TableCell className="pl-5">
                      <div className="flex items-center gap-3">
                        <div className="flex size-9 items-center justify-center rounded-full bg-emerald-50 text-xs font-bold text-emerald-700">
                          {getInitials(member.name)}
                        </div>
                        <div>
                          <p className="font-medium">{member.name}</p>
                          {member.id === user?.id ? (
                            <p className="text-[11px] text-emerald-600">Você</p>
                          ) : null}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <Mail className="size-3.5" /> {member.email}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          member.role === "ADMIN"
                            ? "default"
                            : member.role === "GERENTE"
                              ? "info"
                              : member.role === "ESTOQUE"
                                ? "success"
                                : "secondary"
                        }
                      >
                        {roleLabel(member.role)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={member.active === false ? "danger" : "success"}>
                        {member.active === false ? "Inativo" : "Ativo"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDate(member.createdAt)}
                    </TableCell>
                    <TableCell className="pr-5 text-right">
                      <Button variant="ghost" size="sm" onClick={() => openEdit(member)}>
                        <Pencil className="size-3.5" /> Editar
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar usuário" : "Novo usuário"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Redefina a senha ou altere o cargo. Usuário inativo perde o acesso imediatamente."
                : "Crie o login individual do funcionário. A senha inicial deve ser trocada por ele."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={saveUser} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="user-name">Nome completo</Label>
              <Input
                id="user-name"
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                autoFocus
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="user-email">E-mail</Label>
              <Input
                id="user-email"
                type="email"
                value={form.email}
                onChange={(event) =>
                  setForm((current) => ({ ...current, email: event.target.value }))
                }
                disabled={Boolean(editing)}
                required
              />
              {editing ? (
                <p className="text-[11px] text-muted-foreground">
                  O e-mail de login não pode ser alterado.
                </p>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor="user-password">
                {editing ? "Nova senha (opcional)" : "Senha inicial"}
              </Label>
              <Input
                id="user-password"
                type="password"
                value={form.password}
                onChange={(event) =>
                  setForm((current) => ({ ...current, password: event.target.value }))
                }
                placeholder={editing ? "Deixe vazio para manter" : "Mínimo de 8 caracteres"}
                minLength={editing ? undefined : 8}
                required={!editing}
                autoComplete="new-password"
              />
            </div>
            <div className="space-y-2">
              <Label>Cargo</Label>
              <Select
                value={form.role}
                onValueChange={(value) =>
                  setForm((current) => ({ ...current, role: value as Role }))
                }
                disabled={editing?.id === user?.id}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="VENDEDOR">Vendedor</SelectItem>
                  <SelectItem value="ESTOQUE">Estoquista</SelectItem>
                  <SelectItem value="GERENTE">Gerente</SelectItem>
                  <SelectItem value="ADMIN">Administrador</SelectItem>
                </SelectContent>
              </Select>
              {editing?.id === user?.id ? (
                <p className="text-[11px] text-muted-foreground">
                  Você não pode alterar o próprio cargo.
                </p>
              ) : null}
            </div>

            {editing ? (
              <button
                type="button"
                disabled={editing.id === user?.id}
                onClick={() => setForm((current) => ({ ...current, active: !current.active }))}
                className={cn(
                  "flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-sm disabled:opacity-50",
                  form.active ? "border-border" : "border-red-200 bg-red-50",
                )}
              >
                <span className="flex items-center gap-2">
                  {form.active ? <Check className="size-4 text-emerald-600" /> : <UserX className="size-4 text-red-600" />}
                  <span className="font-medium">{form.active ? "Usuário ativo" : "Usuário inativo"}</span>
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {form.active ? "Pode acessar o sistema" : "Acesso bloqueado"}
                </span>
              </button>
            ) : null}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="size-4 animate-spin" /> : null}
                {editing ? "Salvar" : "Criar usuário"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
