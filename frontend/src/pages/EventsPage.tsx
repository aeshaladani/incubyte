import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { BookingModal } from "../components/BookingModal";
import { EmptyState } from "../components/EmptyState";
import { EventCardsSkeleton } from "../components/Skeletons";
import { ApiClientError, eventsApi } from "../lib/apiClient";
import { dollarsToCents, formatCents, formatLocalDateParts } from "../lib/format";
import type { EventCategory, EventItem, EventSearchFilters } from "../types/api";

const CATEGORY_STYLES: Record<EventCategory, string> = {
  CONCERT: "bg-[#FCECE8] text-[#A23520] border-[#F6CEC4]",
  CONFERENCE: "bg-indigo-50 text-indigo-800 border-indigo-200",
  SPORTS: "bg-emerald-50 text-emerald-800 border-emerald-200",
  THEATRE: "bg-amber-50 text-amber-800 border-amber-200",
};

interface FilterFormState {
  q: string;
  venue: string;
  category: EventCategory | "";
  dateFrom: string;
  dateTo: string;
  minPriceDollars: string;
  maxPriceDollars: string;
}

const EMPTY_FILTERS: FilterFormState = {
  q: "",
  venue: "",
  category: "",
  dateFrom: "",
  dateTo: "",
  minPriceDollars: "",
  maxPriceDollars: "",
};

function hasActiveFilters(filters: FilterFormState): boolean {
  return [
    filters.q,
    filters.venue,
    filters.category,
    filters.dateFrom,
    filters.dateTo,
    filters.minPriceDollars,
    filters.maxPriceDollars,
  ].some((value) => value.trim() !== "");
}

function getBookingDisabledReason(event: EventItem): string | null {
  if (new Date(event.startsAt).getTime() <= Date.now()) {
    return "Event has already started";
  }
  if (event.seatsAvailable <= 0) {
    return "Event is sold out";
  }
  return null;
}

export function EventsPage() {
  const [draftFilters, setDraftFilters] = useState<FilterFormState>(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<FilterFormState>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null);

  const isFiltering = useMemo(() => hasActiveFilters(appliedFilters), [appliedFilters]);

  const queryParams = useMemo<EventSearchFilters>(
    () => ({
      q: appliedFilters.q.trim() || undefined,
      venue: appliedFilters.venue.trim() || undefined,
      category: appliedFilters.category || undefined,
      dateFrom: appliedFilters.dateFrom || undefined,
      dateTo: appliedFilters.dateTo || undefined,
      minPrice: dollarsToCents(appliedFilters.minPriceDollars),
      maxPrice: dollarsToCents(appliedFilters.maxPriceDollars),
      page,
      limit: 9,
    }),
    [appliedFilters, page],
  );

  const eventsQuery = useQuery({
    queryKey: isFiltering ? ["events-search", queryParams] : ["events", page],
    queryFn: () => (isFiltering ? eventsApi.search(queryParams) : eventsApi.list(page, 9)),
  });

  const handleApplyFilters = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPage(1);
    setAppliedFilters(draftFilters);
  };

  const handleResetFilters = () => {
    setDraftFilters(EMPTY_FILTERS);
    setAppliedFilters(EMPTY_FILTERS);
    setPage(1);
  };

  const data = eventsQuery.data;

  return (
    <div className="space-y-8">
      <section className="flex flex-col justify-between gap-4 border-b border-[#E5DFD3] pb-6 md:flex-row md:items-end">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#C84B31]">
            Upcoming Schedule
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#121620] sm:text-4xl">
            Discover Live Events
          </h1>
          <p className="mt-1.5 text-sm text-[#535C6E]">
            All times are displayed in your local timezone. Select an event to reserve seats.
          </p>
        </div>
        {data ? (
          <p className="font-mono text-xs text-[#535C6E]">
            Showing {data.events.length} of {data.pagination.total} upcoming events
          </p>
        ) : null}
      </section>

      <section aria-label="Search and filter events">
        <form
          onSubmit={handleApplyFilters}
          className="grid gap-3 rounded-2xl border border-[#E5DFD3] bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-4"
        >
          <div>
            <label htmlFor="filter-q" className="block text-xs font-semibold text-[#374151]">
              Event name
            </label>
            <input
              id="filter-q"
              type="search"
              value={draftFilters.q}
              onChange={(e) => setDraftFilters((prev) => ({ ...prev, q: e.target.value }))}
              placeholder="Search by title..."
              className="mt-1 w-full rounded-xl border border-[#D7CFC0] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="filter-venue" className="block text-xs font-semibold text-[#374151]">
              Venue
            </label>
            <input
              id="filter-venue"
              type="text"
              value={draftFilters.venue}
              onChange={(e) => setDraftFilters((prev) => ({ ...prev, venue: e.target.value }))}
              placeholder="Arena, hall, club..."
              className="mt-1 w-full rounded-xl border border-[#D7CFC0] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="filter-category" className="block text-xs font-semibold text-[#374151]">
              Category
            </label>
            <select
              id="filter-category"
              value={draftFilters.category}
              onChange={(e) =>
                setDraftFilters((prev) => ({
                  ...prev,
                  category: e.target.value as EventCategory | "",
                }))
              }
              className="mt-1 w-full rounded-xl border border-[#D7CFC0] bg-white px-3 py-2 text-sm"
            >
              <option value="">All categories</option>
              <option value="CONCERT">Concert</option>
              <option value="CONFERENCE">Conference</option>
              <option value="SPORTS">Sports</option>
              <option value="THEATRE">Theatre</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="filter-min-price"
                className="block text-xs font-semibold text-[#374151]"
              >
                Min price ($)
              </label>
              <input
                id="filter-min-price"
                type="number"
                min={0}
                step="0.01"
                value={draftFilters.minPriceDollars}
                onChange={(e) =>
                  setDraftFilters((prev) => ({ ...prev, minPriceDollars: e.target.value }))
                }
                placeholder="0"
                className="mt-1 w-full rounded-xl border border-[#D7CFC0] px-2.5 py-2 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="filter-max-price"
                className="block text-xs font-semibold text-[#374151]"
              >
                Max price ($)
              </label>
              <input
                id="filter-max-price"
                type="number"
                min={0}
                step="0.01"
                value={draftFilters.maxPriceDollars}
                onChange={(e) =>
                  setDraftFilters((prev) => ({ ...prev, maxPriceDollars: e.target.value }))
                }
                placeholder="500"
                className="mt-1 w-full rounded-xl border border-[#D7CFC0] px-2.5 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="filter-date-from"
              className="block text-xs font-semibold text-[#374151]"
            >
              From date
            </label>
            <input
              id="filter-date-from"
              type="date"
              value={draftFilters.dateFrom}
              onChange={(e) => setDraftFilters((prev) => ({ ...prev, dateFrom: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-[#D7CFC0] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="filter-date-to" className="block text-xs font-semibold text-[#374151]">
              To date
            </label>
            <input
              id="filter-date-to"
              type="date"
              value={draftFilters.dateTo}
              onChange={(e) => setDraftFilters((prev) => ({ ...prev, dateTo: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-[#D7CFC0] px-3 py-2 text-sm"
            />
          </div>

          <div className="flex items-end gap-2 sm:col-span-2">
            <button
              type="submit"
              className="flex-1 rounded-xl bg-[#121620] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#232B3E]"
            >
              Apply filters
            </button>
            <button
              type="button"
              onClick={handleResetFilters}
              className="rounded-xl border border-[#D7CFC0] bg-white px-4 py-2.5 text-sm font-semibold text-[#121620] transition hover:bg-[#F3EFE6]"
            >
              Reset
            </button>
          </div>
        </form>
      </section>

      {eventsQuery.isLoading ? (
        <EventCardsSkeleton />
      ) : eventsQuery.isError ? (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-900"
        >
          <p className="font-semibold">Unable to load events</p>
          <p className="mt-1">
            {eventsQuery.error instanceof ApiClientError
              ? eventsQuery.error.message
              : "Check your connection or filters and try again."}
          </p>
        </div>
      ) : !data || data.events.length === 0 ? (
        <EmptyState
          title="No upcoming events found"
          description={
            isFiltering
              ? "Try broadening your search filters or resetting them to view all scheduled events."
              : "Check back soon for newly announced events."
          }
          action={
            isFiltering ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className="rounded-xl bg-[#121620] px-4 py-2 text-sm font-semibold text-white hover:bg-[#232B3E]"
              >
                Clear filters
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.events.map((event) => {
              const { dateLabel, timeLabel } = formatLocalDateParts(event.startsAt);
              const disabledReason = getBookingDisabledReason(event);

              return (
                <article
                  key={event.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#E5DFD3] bg-white p-5 shadow-xs transition hover:border-[#C84B31]/50 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wide ${CATEGORY_STYLES[event.category]}`}
                      >
                        {event.category}
                      </span>
                      <span className="font-mono text-xs text-[#535C6E]">{event.code}</span>
                    </div>

                    <h2 className="mt-3 text-xl font-bold text-[#121620]">{event.name}</h2>
                    <p className="mt-1 text-sm font-medium text-[#374151]">{event.venue}</p>

                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#535C6E]">
                      <span>{dateLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{timeLabel}</span>
                    </div>
                  </div>

                  <div className="mt-5 flex items-end justify-between border-t border-[#F0EAE0] pt-4">
                    <div>
                      <p className="font-mono text-lg font-bold text-[#121620]">
                        {formatCents(event.priceCents)}
                      </p>
                      <p
                        className={`text-xs font-medium ${
                          event.seatsAvailable === 0 ? "text-rose-700" : "text-[#535C6E]"
                        }`}
                      >
                        {event.seatsAvailable === 0
                          ? "Sold out"
                          : `${String(event.seatsAvailable)} seats available`}
                      </p>
                    </div>

                    <span title={disabledReason ?? undefined}>
                      <button
                        type="button"
                        disabled={disabledReason !== null}
                        title={disabledReason ?? "Reserve tickets for this event"}
                        onClick={() => setSelectedEvent(event)}
                        className="rounded-xl bg-[#C84B31] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#AE3D25] disabled:cursor-not-allowed disabled:bg-[#D7CFC0] disabled:text-[#535C6E]"
                      >
                        Book
                      </button>
                    </span>
                  </div>
                </article>
              );
            })}
          </div>

          {data.pagination.totalPages > 1 ? (
            <nav
              aria-label="Events pagination"
              className="flex items-center justify-between border-t border-[#E5DFD3] pt-4"
            >
              <button
                type="button"
                disabled={data.pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-xl border border-[#D7CFC0] bg-white px-4 py-2 text-sm font-semibold text-[#121620] hover:bg-[#F3EFE6] disabled:opacity-40"
              >
                Previous
              </button>
              <span className="font-mono text-xs text-[#535C6E]">
                Page {data.pagination.page} of {data.pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={data.pagination.page >= data.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-xl border border-[#D7CFC0] bg-white px-4 py-2 text-sm font-semibold text-[#121620] hover:bg-[#F3EFE6] disabled:opacity-40"
              >
                Next
              </button>
            </nav>
          ) : null}
        </>
      )}

      <BookingModal event={selectedEvent} onClose={() => setSelectedEvent(null)} />
    </div>
  );
}
