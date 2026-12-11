import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Card,
  Code,
  CopyButton,
  Divider,
  Grid,
  Group,
  Loader,
  Modal,
  Pagination,
  Paper,
  ScrollArea,
  Select,
  Stack,
  Switch,
  Table,
  Text,
  TextInput,
  Title,
  Tooltip,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import dayjs from "dayjs";
import {
  Calendar,
  Check,
  Copy,
  Eye,
  FileText,
  FilterX,
  RefreshCw,
  Search,
  Terminal,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../../api/client";
import type { InternLogEntry } from "../../api/types";
import { EmptyState } from "../../components/Common/EmptyState";

const LEVEL_OPTIONS = [
  { value: "info", label: "INFO" },
  { value: "warning", label: "WARNING" },
  { value: "error", label: "ERROR" },
  { value: "debug", label: "DEBUG" },
];

const CHANNEL_OPTIONS = [
  { value: "http", label: "http" },
  { value: "invoice", label: "invoice" },
  { value: "despatch", label: "despatch" },
  { value: "document", label: "document" },
  { value: "voiding", label: "voiding" },
  { value: "xml", label: "xml" },
  { value: "sunat", label: "sunat" },
  { value: "greenter", label: "greenter" },
  { value: "job", label: "job" },
  { value: "webhook", label: "webhook" },
  { value: "email", label: "email" },
  { value: "mail", label: "mail" },
  { value: "auth", label: "auth" },
  { value: "system", label: "system" },
];

const LEVEL_COLORS: Record<string, string> = {
  error: "red",
  warning: "orange",
  info: "blue",
  debug: "gray",
};

const CHANNEL_COLORS: Record<string, string> = {
  http: "indigo",
  invoice: "blue",
  despatch: "lime",
  document: "teal",
  voiding: "red",
  xml: "cyan",
  sunat: "teal",
  greenter: "cyan",
  job: "violet",
  webhook: "grape",
  email: "pink",
  mail: "pink",
  auth: "orange",
  system: "dark",
};

function getLevelColor(level: string): string {
  return LEVEL_COLORS[level.toLowerCase()] || "gray";
}

function getChannelColor(channel: string): string {
  return CHANNEL_COLORS[channel.toLowerCase()] || "gray";
}

function getStatusCodeColor(statusCode: number): string {
  if (statusCode >= 500) return "red";
  if (statusCode >= 400) return "orange";
  if (statusCode >= 300) return "blue";
  if (statusCode >= 200) return "green";
  return "gray";
}

function getDurationColor(durationMs: number): string {
  if (durationMs >= 1500) return "red";
  if (durationMs >= 500) return "orange";
  if (durationMs >= 200) return "yellow";
  return "teal";
}

function formatTimestampShort(ts?: string): string {
  if (!ts) return "—";
  const parsed = dayjs(ts);
  return parsed.isValid() ? parsed.format("HH:mm:ss.SSS") : ts;
}

function formatTimestampFull(ts?: string): string {
  if (!ts) return "—";
  const parsed = dayjs(ts);
  return parsed.isValid() ? parsed.format("YYYY-MM-DD HH:mm:ss.SSS") : ts;
}

function formatContextJson(context: InternLogEntry["context"]): string {
  if (context === null || context === undefined) return "";
  if (typeof context === "string") {
    const trimmed = context.trim();
    if (!trimmed) return "";
    try {
      return JSON.stringify(JSON.parse(trimmed), null, 2);
    } catch {
      return context;
    }
  }
  try {
    return JSON.stringify(context, null, 2);
  } catch {
    return String(context);
  }
}

export function InternLogsPage() {
  const today = useMemo(() => dayjs().format("YYYY-MM-DD"), []);

  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [datesReady, setDatesReady] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>(today);

  const [level, setLevel] = useState<string>("");
  const [channel, setChannel] = useState<string>("");
  const [documentNumber, setDocumentNumber] = useState<string>("");
  const [search, setSearch] = useState<string>("");

  const [debouncedDocNumber] = useDebouncedValue(documentNumber, 300);
  const [debouncedSearch] = useDebouncedValue(search, 300);

  const [logs, setLogs] = useState<InternLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalLogs, setTotalLogs] = useState(0);

  const [selectedEntry, setSelectedEntry] = useState<InternLogEntry | null>(
    null,
  );
  const [modalOpen, setModalOpen] = useState(false);

  const loadDates = useCallback(async () => {
    try {
      const dates = await api.admin.getInternLogDates();
      const sorted = Array.from(new Set(dates)).sort((a, b) =>
        b.localeCompare(a),
      );
      setAvailableDates(sorted);
      setSelectedDate((current) => {
        if (current && sorted.includes(current)) return current;
        return sorted[0] || today;
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "No se pudieron obtener las fechas disponibles";
      notifications.show({
        title: "Error cargando fechas",
        message,
        color: "red",
      });
      setSelectedDate((current) => current || today);
    } finally {
      setDatesReady(true);
    }
  }, [today]);

  const fetchLogs = useCallback(
    async (silent: boolean) => {
      if (!datesReady) return;
      try {
        const res = await api.admin.getInternLogs({
          date: selectedDate || undefined,
          level: level || undefined,
          channel: channel || undefined,
          document_number: debouncedDocNumber.trim() || undefined,
          search: debouncedSearch.trim() || undefined,
          page,
          per_page: 50,
        });

        setLogs(res.data);
        setTotalPages(Math.max(1, res.last_page || 1));
        setTotalLogs(res.total ?? res.data.length);
      } catch (err: unknown) {
        if (!silent) {
          const message =
            err instanceof Error
              ? err.message
              : "No se pudieron cargar los logs internos";
          notifications.show({
            title: "Error cargando logs",
            message,
            color: "red",
          });
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [
      datesReady,
      selectedDate,
      level,
      channel,
      debouncedDocNumber,
      debouncedSearch,
      page,
    ],
  );

  useEffect(() => {
    let active = true;
    api.admin
      .getInternLogDates()
      .then((dates) => {
        if (!active) return;
        const sorted = Array.from(new Set(dates)).sort((a, b) =>
          b.localeCompare(a),
        );
        setAvailableDates(sorted);
        setSelectedDate((current) => {
          if (current && sorted.includes(current)) return current;
          return sorted[0] || today;
        });
      })
      .catch((err: unknown) => {
        if (!active) return;
        const message =
          err instanceof Error
            ? err.message
            : "No se pudieron obtener las fechas disponibles";
        notifications.show({
          title: "Error cargando fechas",
          message,
          color: "red",
        });
        setSelectedDate((current) => current || today);
      })
      .finally(() => {
        if (active) setDatesReady(true);
      });

    return () => {
      active = false;
    };
  }, [today]);

  useEffect(() => {
    if (!datesReady) return;
    let active = true;

    api.admin
      .getInternLogs({
        date: selectedDate || undefined,
        level: level || undefined,
        channel: channel || undefined,
        document_number: debouncedDocNumber.trim() || undefined,
        search: debouncedSearch.trim() || undefined,
        page,
        per_page: 50,
      })
      .then((res) => {
        if (!active) return;
        setLogs(res.data);
        setTotalPages(Math.max(1, res.last_page || 1));
        setTotalLogs(res.total ?? res.data.length);
      })
      .catch((err: unknown) => {
        if (!active) return;
        const message =
          err instanceof Error
            ? err.message
            : "No se pudieron cargar los logs internos";
        notifications.show({
          title: "Error cargando logs",
          message,
          color: "red",
        });
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      });

    return () => {
      active = false;
    };
  }, [
    datesReady,
    selectedDate,
    level,
    channel,
    debouncedDocNumber,
    debouncedSearch,
    page,
  ]);

  useEffect(() => {
    if (!autoRefresh || !datesReady) return;
    const interval = window.setInterval(() => {
      setRefreshing(true);
      void fetchLogs(true);
    }, 5000);
    return () => window.clearInterval(interval);
  }, [autoRefresh, datesReady, fetchLogs]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await loadDates();
    await fetchLogs(false);
  };

  const handleClearFilters = () => {
    setLevel("");
    setChannel("");
    setDocumentNumber("");
    setSearch("");
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    level || channel || documentNumber.trim() || search.trim(),
  );

  const dateOptions = useMemo(() => {
    const merged = Array.from(
      new Set([selectedDate, ...availableDates].filter(Boolean)),
    ).sort((a, b) => b.localeCompare(a));

    return merged.map((d) => ({
      value: d,
      label: d === today ? `${d} (Hoy)` : d,
    }));
  }, [availableDates, selectedDate, today]);

  const openInspectModal = (entry: InternLogEntry) => {
    setSelectedEntry(entry);
    setModalOpen(true);
  };

  const formattedContext = useMemo(
    () => formatContextJson(selectedEntry?.context),
    [selectedEntry],
  );

  return (
    <Stack gap="xl">
      {/* Header */}
      <Group justify="space-between" align="center" wrap="wrap" gap="sm">
        <Box>
          <Group gap="xs" align="center">
            <Terminal size={22} color="var(--mantine-color-teal-7)" />
            <Title
              order={2}
              fw={700}
              c="gray.9"
              style={{ letterSpacing: "-0.4px" }}
            >
              Logs Internos del Sistema
            </Title>
            {autoRefresh && (
              <Badge size="xs" variant="dot" color="teal">
                En vivo (5s)
              </Badge>
            )}
          </Group>
          <Text size="sm" c="dimmed">
            Bitácora técnica de peticiones HTTP, envíos SUNAT, Greenter, jobs y
            webhooks
          </Text>
        </Box>

        <Group gap="md" align="center">
          <Switch
            label="Auto-actualizar"
            size="sm"
            color="teal"
            checked={autoRefresh}
            onChange={(e) => setAutoRefresh(e.currentTarget.checked)}
          />
          <Button
            leftSection={<RefreshCw size={16} />}
            variant="default"
            size="sm"
            onClick={() => void handleManualRefresh()}
            loading={loading || refreshing}
          >
            Actualizar
          </Button>
        </Group>
      </Group>

      {/* Filters Card */}
      <Card
        withBorder
        radius="md"
        p="md"
        style={{ backgroundColor: "#ffffff" }}
      >
        <Grid gap="sm" align="flex-end">
          <Grid.Col span={{ base: 12, sm: 6, md: 2 }}>
            <Select
              label="Fecha"
              leftSection={<Calendar size={15} />}
              data={dateOptions}
              value={selectedDate}
              onChange={(val) => {
                setSelectedDate(val || today);
                setPage(1);
              }}
              allowDeselect={false}
              searchable
            />
          </Grid.Col>

          <Grid.Col span={{ base: 12, sm: 6, md: 2 }}>
            <Select
              label="Nivel"
              placeholder="Todos"
              clearable
              data={LEVEL_OPTIONS}
              value={level || null}
              onChange={(val) => {
                setLevel(val || "");
                setPage(1);
              }}
            />
          </Grid.Col>

          <Grid.Col span={{ base: 12, sm: 6, md: 2 }}>
            <Select
              label="Canal"
              placeholder="Todos"
              clearable
              data={CHANNEL_OPTIONS}
              value={channel || null}
              onChange={(val) => {
                setChannel(val || "");
                setPage(1);
              }}
            />
          </Grid.Col>

          <Grid.Col span={{ base: 12, sm: 6, md: 2.5 }}>
            <TextInput
              label="Comprobante"
              placeholder="Ej. F001-00000123"
              leftSection={<FileText size={15} />}
              value={documentNumber}
              onChange={(e) => {
                setDocumentNumber(e.currentTarget.value.toUpperCase());
                setPage(1);
              }}
            />
          </Grid.Col>

          <Grid.Col span={{ base: 12, md: hasActiveFilters ? 2.5 : 3.5 }}>
            <TextInput
              label="Búsqueda libre"
              placeholder="Mensaje, request_id, ruta, error..."
              leftSection={<Search size={15} />}
              value={search}
              onChange={(e) => {
                setSearch(e.currentTarget.value);
                setPage(1);
              }}
            />
          </Grid.Col>

          {hasActiveFilters && (
            <Grid.Col span={{ base: 12, md: 1 }}>
              <Tooltip label="Limpiar filtros">
                <Button
                  variant="light"
                  color="gray"
                  fullWidth
                  onClick={handleClearFilters}
                  leftSection={<FilterX size={15} />}
                >
                  Limpiar
                </Button>
              </Tooltip>
            </Grid.Col>
          )}
        </Grid>
      </Card>

      {/* Logs Table Card */}
      <Card
        withBorder
        radius="md"
        p="lg"
        style={{ backgroundColor: "#ffffff" }}
      >
        <Group justify="space-between" mb="md">
          <Group gap="xs">
            <Text size="sm" fw={600} c="gray.7">
              {totalLogs} eventos registrados
            </Text>
            {selectedDate && (
              <Badge size="sm" variant="light" color="gray">
                {selectedDate}
              </Badge>
            )}
          </Group>
          {totalPages > 1 && (
            <Text size="xs" c="dimmed">
              Página {page} de {totalPages}
            </Text>
          )}
        </Group>

        {loading ? (
          <Box py="xl" ta="center">
            <Loader color="teal" />
          </Box>
        ) : logs.length === 0 ? (
          <EmptyState
            title="Sin registros para los filtros seleccionados"
            description="Prueba cambiando la fecha o limpiando los filtros de nivel, canal o búsqueda."
            icon={<Terminal size={36} />}
            actionText={hasActiveFilters ? "Limpiar filtros" : undefined}
            onAction={hasActiveFilters ? handleClearFilters : undefined}
          />
        ) : (
          <Table.ScrollContainer minWidth={980}>
            <Table verticalSpacing="sm" highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th style={{ width: 125 }}>Hora</Table.Th>
                  <Table.Th style={{ width: 95 }}>Nivel</Table.Th>
                  <Table.Th style={{ width: 105 }}>Canal</Table.Th>
                  <Table.Th style={{ width: 155 }}>Estado / Duración</Table.Th>
                  <Table.Th style={{ width: 150 }}>Comprobante</Table.Th>
                  <Table.Th>Mensaje</Table.Th>
                  <Table.Th style={{ width: 70, textAlign: "right" }}>
                    Detalle
                  </Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {logs.map((entry, idx) => (
                  <Table.Tr
                    key={
                      entry.id ??
                      `${entry.timestamp}-${entry.request_id ?? "row"}-${idx}`
                    }
                    onClick={() => openInspectModal(entry)}
                    style={{ cursor: "pointer" }}
                  >
                    <Table.Td>
                      <Tooltip label={formatTimestampFull(entry.timestamp)}>
                        <Text
                          size="xs"
                          fw={600}
                          c="gray.7"
                          style={{ fontFamily: "monospace" }}
                        >
                          {formatTimestampShort(entry.timestamp)}
                        </Text>
                      </Tooltip>
                    </Table.Td>

                    <Table.Td>
                      <Badge
                        size="xs"
                        variant="light"
                        color={getLevelColor(entry.level)}
                      >
                        {String(entry.level).toUpperCase()}
                      </Badge>
                    </Table.Td>

                    <Table.Td>
                      <Badge
                        size="xs"
                        variant="outline"
                        color={getChannelColor(entry.channel)}
                      >
                        {entry.channel}
                      </Badge>
                    </Table.Td>

                    <Table.Td>
                      <Group gap={6} wrap="nowrap">
                        {entry.status_code !== null &&
                        entry.status_code !== undefined ? (
                          <Badge
                            size="xs"
                            variant="filled"
                            color={getStatusCodeColor(entry.status_code)}
                          >
                            {entry.status_code}
                          </Badge>
                        ) : (
                          <Text size="xs" c="dimmed">
                            —
                          </Text>
                        )}
                        {entry.duration_ms !== null &&
                          entry.duration_ms !== undefined && (
                            <Badge
                              size="xs"
                              variant="light"
                              color={getDurationColor(entry.duration_ms)}
                            >
                              {entry.duration_ms} ms
                            </Badge>
                          )}
                      </Group>
                    </Table.Td>

                    <Table.Td>
                      {entry.document_number ? (
                        <Badge
                          size="xs"
                          variant="light"
                          color="teal"
                          style={{ fontFamily: "monospace" }}
                        >
                          {entry.document_number}
                        </Badge>
                      ) : (
                        <Text size="xs" c="dimmed">
                          —
                        </Text>
                      )}
                    </Table.Td>

                    <Table.Td style={{ maxWidth: 420 }}>
                      <Stack gap={2}>
                        <Text size="sm" c="gray.9" lineClamp={2}>
                          {entry.message}
                        </Text>
                        {(entry.event || entry.method || entry.path || entry.url) && (
                          <Text
                            size="xs"
                            c="dimmed"
                            truncate
                            style={{ fontFamily: "monospace" }}
                          >
                            {[entry.event, entry.method, entry.path || entry.url]
                              .filter(Boolean)
                              .join(" · ")}
                          </Text>
                        )}
                      </Stack>
                    </Table.Td>

                    <Table.Td style={{ textAlign: "right" }}>
                      <Tooltip label="Inspeccionar evento">
                        <ActionIcon
                          variant="light"
                          color="teal"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            openInspectModal(entry);
                          }}
                        >
                          <Eye size={14} />
                        </ActionIcon>
                      </Tooltip>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        )}

        {totalPages > 1 && (
          <Group justify="center" mt="xl">
            <Pagination
              total={totalPages}
              value={page}
              onChange={setPage}
              color="teal"
            />
          </Group>
        )}
      </Card>

      {/* Inspection Modal */}
      <Modal
        opened={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          <Group gap="xs">
            <Terminal size={18} color="var(--mantine-color-teal-7)" />
            <Text fw={700} size="md">
              Detalle del Log Interno
            </Text>
            {selectedEntry && (
              <Badge
                size="xs"
                variant="light"
                color={getLevelColor(selectedEntry.level)}
              >
                {String(selectedEntry.level).toUpperCase()}
              </Badge>
            )}
          </Group>
        }
        size="xl"
      >
        {selectedEntry && (
          <Stack gap="md">
            {/* Summary badges & timestamp */}
            <Paper
              withBorder
              p="md"
              radius="md"
              style={{ backgroundColor: "#fafafa" }}
            >
              <Group justify="space-between" align="flex-start" wrap="wrap">
                <Group gap={6}>
                  <Badge
                    size="sm"
                    variant="light"
                    color={getLevelColor(selectedEntry.level)}
                  >
                    {String(selectedEntry.level).toUpperCase()}
                  </Badge>
                  <Badge
                    size="sm"
                    variant="outline"
                    color={getChannelColor(selectedEntry.channel)}
                  >
                    {selectedEntry.channel}
                  </Badge>
                  {selectedEntry.status_code !== null &&
                    selectedEntry.status_code !== undefined && (
                      <Badge
                        size="sm"
                        variant="filled"
                        color={getStatusCodeColor(selectedEntry.status_code)}
                      >
                        HTTP {selectedEntry.status_code}
                      </Badge>
                    )}
                  {selectedEntry.duration_ms !== null &&
                    selectedEntry.duration_ms !== undefined && (
                      <Badge
                        size="sm"
                        variant="light"
                        color={getDurationColor(selectedEntry.duration_ms)}
                      >
                        {selectedEntry.duration_ms} ms
                      </Badge>
                    )}
                  {selectedEntry.document_number && (
                    <Badge
                      size="sm"
                      variant="light"
                      color="teal"
                      style={{ fontFamily: "monospace" }}
                    >
                      {selectedEntry.document_number}
                    </Badge>
                  )}
                </Group>

                <Text
                  size="xs"
                  fw={600}
                  c="dimmed"
                  style={{ fontFamily: "monospace" }}
                >
                  {formatTimestampFull(selectedEntry.timestamp)}
                </Text>
              </Group>

              <Divider my="sm" />

              <Text size="sm" fw={600} c="gray.9" style={{ wordBreak: "break-word" }}>
                {selectedEntry.message}
              </Text>

              {(selectedEntry.event || selectedEntry.method || selectedEntry.path || selectedEntry.url) && (
                <Text
                  size="xs"
                  c="dimmed"
                  mt={6}
                  style={{ fontFamily: "monospace", wordBreak: "break-all" }}
                >
                  {[
                    selectedEntry.event,
                    selectedEntry.method,
                    selectedEntry.path || selectedEntry.url,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              )}
            </Paper>

            {/* Correlation Identifiers */}
            <Grid gap="sm">
              <Grid.Col span={{ base: 12, sm: 4 }}>
                <Paper withBorder p="sm" radius="md">
                  <Text size="xs" fw={700} c="dimmed" tt="uppercase">
                    request_id
                  </Text>
                  <Group justify="space-between" gap="xs" mt={4} wrap="nowrap">
                    <Text
                      size="xs"
                      fw={600}
                      truncate
                      style={{ fontFamily: "monospace" }}
                    >
                      {selectedEntry.request_id || "—"}
                    </Text>
                    {selectedEntry.request_id && (
                      <CopyButton value={String(selectedEntry.request_id)}>
                        {({ copied, copy }) => (
                          <Tooltip label={copied ? "Copiado" : "Copiar"}>
                            <ActionIcon
                              size="xs"
                              variant="subtle"
                              color={copied ? "teal" : "gray"}
                              onClick={copy}
                            >
                              {copied ? <Check size={12} /> : <Copy size={12} />}
                            </ActionIcon>
                          </Tooltip>
                        )}
                      </CopyButton>
                    )}
                  </Group>
                </Paper>
              </Grid.Col>

              <Grid.Col span={{ base: 12, sm: 4 }}>
                <Paper withBorder p="sm" radius="md">
                  <Text size="xs" fw={700} c="dimmed" tt="uppercase">
                    user_id
                  </Text>
                  <Text
                    size="xs"
                    fw={600}
                    mt={4}
                    style={{ fontFamily: "monospace" }}
                  >
                    {selectedEntry.user_id !== null &&
                    selectedEntry.user_id !== undefined
                      ? String(selectedEntry.user_id)
                      : "—"}
                  </Text>
                </Paper>
              </Grid.Col>

              <Grid.Col span={{ base: 12, sm: 4 }}>
                <Paper withBorder p="sm" radius="md">
                  <Text size="xs" fw={700} c="dimmed" tt="uppercase">
                    company_id
                  </Text>
                  <Group justify="space-between" gap="xs" mt={4} wrap="nowrap">
                    <Text
                      size="xs"
                      fw={600}
                      truncate
                      style={{ fontFamily: "monospace" }}
                    >
                      {selectedEntry.company_id !== null &&
                      selectedEntry.company_id !== undefined
                        ? String(selectedEntry.company_id)
                        : "—"}
                    </Text>
                    {selectedEntry.company_id !== null &&
                      selectedEntry.company_id !== undefined && (
                        <CopyButton value={String(selectedEntry.company_id)}>
                          {({ copied, copy }) => (
                            <Tooltip label={copied ? "Copiado" : "Copiar"}>
                              <ActionIcon
                                size="xs"
                                variant="subtle"
                                color={copied ? "teal" : "gray"}
                                onClick={copy}
                              >
                                {copied ? (
                                  <Check size={12} />
                                ) : (
                                  <Copy size={12} />
                                )}
                              </ActionIcon>
                            </Tooltip>
                          )}
                        </CopyButton>
                      )}
                  </Group>
                </Paper>
              </Grid.Col>
            </Grid>

            {/* Formatted JSON Context */}
            <Box>
              <Group justify="space-between" mb={6}>
                <Text size="xs" fw={700} c="dimmed" tt="uppercase">
                  Contexto JSON
                </Text>
                {formattedContext && (
                  <CopyButton value={formattedContext}>
                    {({ copied, copy }) => (
                      <Button
                        size="xs"
                        variant="subtle"
                        color={copied ? "teal" : "gray"}
                        leftSection={
                          copied ? <Check size={13} /> : <Copy size={13} />
                        }
                        onClick={copy}
                      >
                        {copied ? "Copiado" : "Copiar JSON"}
                      </Button>
                    )}
                  </CopyButton>
                )}
              </Group>

              {formattedContext ? (
                <ScrollArea.Autosize mah={380} type="auto">
                  <Code
                    block
                    style={{
                      fontSize: "12px",
                      lineHeight: 1.5,
                      whiteSpace: "pre-wrap",
                      wordBreak: "break-word",
                    }}
                  >
                    {formattedContext}
                  </Code>
                </ScrollArea.Autosize>
              ) : (
                <Paper
                  withBorder
                  p="md"
                  radius="md"
                  style={{ backgroundColor: "#fafafa" }}
                >
                  <Text size="xs" c="dimmed" ta="center">
                    Sin contexto adicional registrado para este evento.
                  </Text>
                </Paper>
              )}
            </Box>
          </Stack>
        )}
      </Modal>
    </Stack>
  );
}
