"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, ScissorsLineDashed } from "lucide-react";
import { AppModal } from "@/components/common/shared/app-modal";
import { CatalogueEmpty, CatalogueSkeleton, CatalogueToolbar } from "./catalogue-toolbar";
import { ConfirmDialog } from "@/components/common/shared/confirm-dialog";
import { ServiceCard } from "@/components/common/services/service-card";
import { ServiceForm } from "@/components/common/services/service-form";
import type {
  ArtistService,
  ServiceFormValues,
} from "@/components/common/services/service-types";
import { Button } from "@/components/ui/button";
import { api, getErrorMessage } from "@/lib/api";
import { invalidateServices } from "@/lib/hooks/use-lookups";

const emptyForm: ServiceFormValues = {
  service_name: "",
  duration_minutes: 60,
  price: "",
};

type ServicesResponse = {
  services?: ArtistService[];
  service?: ArtistService;
  error?: string;
};

export function ServiceManager({ showToolbar }: { showToolbar: boolean }) {
  const pendingScrollId = useRef<number | null>(null);
  const [services, setServices] = useState<ArtistService[]>([]);
  const [values, setValues] = useState<ServiceFormValues>(emptyForm);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ArtistService | null>(null);
  const [deleting, setDeleting] = useState<ArtistService | null>(null);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState("");

  // Search & Filter states
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("all");

  useEffect(() => {
    if (loading || pendingScrollId.current === null) return;

    const targetId = pendingScrollId.current;
    const target = document.querySelector(
      `[data-service-id="${targetId}"]`,
    );

    if (!target) return;

    pendingScrollId.current = null;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [services, loading]);

  // Debounced search effect
  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      void loadServices(search, sortBy);
    }, 300);

    return () => clearTimeout(delayDebounceFn);
  }, [search, sortBy]);

  // Abort the in-flight list request when a newer one starts or the page
  // unmounts, so a slow response for an older search can't overwrite a newer one.
  const listRequestRef = useRef<AbortController | null>(null);

  useEffect(() => () => listRequestRef.current?.abort(), []);

  async function loadServices(searchVal: string, sortVal: string) {
    listRequestRef.current?.abort();
    const controller = new AbortController();
    listRequestRef.current = controller;
    setLoading(true);
    setError("");

    try {
      const { data } = await api.get<ServicesResponse>("/api/services", {
        params: { search: searchVal, sort: sortVal },
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setServices(data.services ?? []);
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(getErrorMessage(err, "Unable to load services."));
    } finally {
      // A newer request owns the loading state now.
      if (!controller.signal.aborted) {
        setInitialLoading(false);
        setLoading(false);
      }
    }
  }

  async function saveService() {
    setLoading(true);
    setError("");

    try {
      const payload = {
        service_name: values.service_name,
        duration_minutes: values.duration_minutes,
        price: Number(values.price),
      };
      const { data } = editing
        ? await api.patch<ServicesResponse>(`/api/services/${editing.id}`, payload)
        : await api.post<ServicesResponse>("/api/services", payload);

      if (!data.service) {
        setError(data.error ?? "Unable to save service.");
      } else {
        const savedService = data.service;
        if (editing) {
          pendingScrollId.current = editing.id;
          setServices((prev) =>
            prev.map((s) => (s.id === savedService.id ? savedService : s))
          );
        } else {
          setServices((prev) => [
            savedService,
            ...prev.filter((s) => s.id !== savedService.id),
          ]);
        }
        // Forms that use the cached services list (booking form) are now out of date.
        invalidateServices();
        cancelEdit();
      }
    } catch (err) {
      setError(getErrorMessage(err, "Unable to save service."));
    } finally {
      setLoading(false);
    }
  }

  async function deleteService() {
    if (!deleting) return;

    setLoading(true);
    setError("");

    try {
      await api.delete(`/api/services/${deleting.id}`);
      const targetId = deleting.id;
      setServices((prev) => prev.filter((s) => s.id !== targetId));
      setDeleting(null);
      invalidateServices();
    } catch (err) {
      setError(getErrorMessage(err, "Unable to delete service."));
    } finally {
      setLoading(false);
    }
  }

  function startEdit(service: ArtistService) {
    setEditing(service);
    setFormOpen(true);
    setValues({
      service_name: service.service_name,
      duration_minutes: service.duration_minutes,
      price: String(Number(service.price)),
    });
  }

  function cancelEdit() {
    setEditing(null);
    setValues(emptyForm);
    setFormOpen(false);
  }

  function startCreate() {
    setEditing(null);
    setValues(emptyForm);
    setFormOpen(true);
  }

  return (
    <div className="space-y-5">
      {showToolbar && (
        <CatalogueToolbar
          item="service"
          search={search}
          setSearch={setSearch}
          sortBy={sortBy}
          setSortBy={setSortBy}
          onAdd={startCreate}
        />
      )}

      {error ? (
        <p className="rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-600">
          {error}
        </p>
      ) : null}

      {initialLoading ? (
        <CatalogueSkeleton />
      ) : services.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {services.map((service) => (
            <div key={service.id} data-service-id={service.id} className="min-w-0 w-full">
              <ServiceCard
                service={service}
                onEdit={startEdit}
                onDelete={setDeleting}
              />
            </div>
          ))}
        </div>
      ) : (
        <CatalogueEmpty title="No services added yet">
          Add services like side mehendi, bridal mehendi, nail extensions,
          or party makeup with duration and price.
        </CatalogueEmpty>
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete service?"
        description={`This will remove ${deleting?.service_name ?? "this service"} from your service list.`}
        confirmText="Delete"
        loading={loading}
        onCancel={() => setDeleting(null)}
        onConfirm={deleteService}
      />

      <AppModal
        open={formOpen}
        icon={<ScissorsLineDashed className="size-5" />}
        title={editing ? "Edit service" : "Add service"}
        description="Add the service name, expected duration, and price shown to clients."
        onClose={cancelEdit}
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-2xl border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
              onClick={cancelEdit}
            >
              Cancel
            </Button>
            <Button
              form="service-form"
              type="submit"
              className="h-11 rounded-2xl bg-[#7c3aed] hover:bg-[#6d28d9] text-white shadow-md shadow-purple-950/10"
              disabled={loading}
            >
              {loading ? (
                <div className="flex items-center gap-2">
                  <Loader2 className="size-4 animate-spin" />
                  <span>{editing ? "Updating..." : "Adding..."}</span>
                </div>
              ) : (
                editing ? "Update service" : "Add service"
              )}
            </Button>
          </>
        }
      >
        <ServiceForm
          values={values}
          loading={loading}
          submitText={editing ? "Update service" : "Add service"}
          onChange={setValues}
          onSubmit={saveService}
          onCancel={cancelEdit}
        />
      </AppModal>
    </div>
  );
}
