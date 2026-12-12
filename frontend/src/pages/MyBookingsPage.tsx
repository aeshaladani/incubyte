import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState } from "../components/EmptyState";
import { BookingsListSkeleton } from "../components/Skeletons";
import { useToast } from "../context/ToastContext";
import { ApiClientError, bookingsApi } from "../lib/apiClient";
import { formatCents, formatLocalDateTime } from "../lib/format";
import type { BookingWithEvent } from "../types/api";

function canCancelBooking(booking: BookingWithEvent): boolean {
  if (booking.status !== "CONFIRMED") {
    return false;
  }
  return new Date(booking.event.startsAt).getTime() > Date.now();
}

export function MyBookingsPage() {
  const [bookingToCancel, setBookingToCancel] = useState<BookingWithEvent | null>(null);
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const bookingsQuery = useQuery({
    queryKey: ["bookings", "me"],
    queryFn: () => bookingsApi.me(),
  });

  const cancelMutation = useMutation({
    mutationFn: (bookingId: string) => bookingsApi.cancel(bookingId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["bookings", "me"] }),
        queryClient.invalidateQueries({ queryKey: ["events"] }),
        queryClient.invalidateQueries({ queryKey: ["events-search"] }),
      ]);
      notify({
        variant: "success",
        title: "Booking cancelled",
        description: "Your tickets have been released back to the event.",
      });
      setBookingToCancel(null);
    },
    onError: (err: unknown) => {
      notify({
        variant: "error",
        title: "Cancellation failed",
        description: err instanceof ApiClientError ? err.message : "Could not cancel booking.",
      });
      setBookingToCancel(null);
    },
  });

  const bookings = bookingsQuery.data?.bookings ?? [];

  return (
    <div className="space-y-6">
      <div className="border-b border-[#E5DFD3] pb-5">
        <p className="font-mono text-xs uppercase tracking-widest text-[#C84B31]">Ticket Wallet</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#121620]">My Bookings</h1>
        <p className="mt-1 text-sm text-[#535C6E]">
          Review your reservations, total paid at booking time, and cancel upcoming tickets.
        </p>
      </div>

      {bookingsQuery.isLoading ? (
        <BookingsListSkeleton />
      ) : bookingsQuery.isError ? (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-900"
        >
          {bookingsQuery.error instanceof ApiClientError
            ? bookingsQuery.error.message
            : "Could not load your bookings."}
        </div>
      ) : bookings.length === 0 ? (
        <EmptyState
          title="No bookings yet"
          description="You haven't reserved tickets for any events yet. Browse upcoming events to book your first seat."
          action={
            <Link
              to="/"
              className="inline-flex rounded-xl bg-[#C84B31] px-4 py-2 text-sm font-semibold text-white hover:bg-[#AE3D25]"
            >
              Browse events
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const cancelAllowed = canCancelBooking(booking);
            const isConfirmed = booking.status === "CONFIRMED";

            return (
              <article
                key={booking.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E5DFD3] bg-white p-5 shadow-xs sm:flex-row sm:items-center"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wide ${
                        isConfirmed
                          ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
                          : "bg-slate-100 text-slate-600 ring-1 ring-slate-200"
                      }`}
                    >
                      {booking.status}
                    </span>
                    <span className="font-mono text-xs text-[#535C6E]">{booking.event.code}</span>
                    {booking.event.deletedAt ? (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                        Event removed from listings
                      </span>
                    ) : null}
                  </div>

                  <h2 className="text-xl font-bold text-[#121620]">{booking.event.name}</h2>
                  <p className="text-sm text-[#374151]">
                    {booking.event.venue} · Starts {formatLocalDateTime(booking.event.startsAt)}
                  </p>
                  <p className="font-mono text-xs text-[#535C6E]">
                    Booked on {formatLocalDateTime(booking.bookedAt)}
                    {booking.cancelledAt
                      ? ` · Cancelled on ${formatLocalDateTime(booking.cancelledAt)}`
                      : ""}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-4 border-t border-[#F0EAE0] pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                  <div className="sm:text-right">
                    <p className="font-mono text-lg font-bold text-[#121620]">
                      {formatCents(booking.totalPriceCents)}
                    </p>
                    <p className="text-xs text-[#535C6E]">
                      {String(booking.tickets)} {booking.tickets === 1 ? "ticket" : "tickets"}
                    </p>
                  </div>

                  {cancelAllowed ? (
                    <button
                      type="button"
                      onClick={() => setBookingToCancel(booking)}
                      className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800 transition hover:bg-rose-100"
                    >
                      Cancel booking
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={bookingToCancel !== null}
        title="Cancel this booking?"
        description={
          bookingToCancel
            ? `Are you sure you want to cancel ${String(bookingToCancel.tickets)} ${bookingToCancel.tickets === 1 ? "ticket" : "tickets"} for "${bookingToCancel.event.name}"? This cannot be undone.`
            : ""
        }
        confirmLabel="Confirm cancel"
        isPending={cancelMutation.isPending}
        onCancel={() => setBookingToCancel(null)}
        onConfirm={() => {
          if (bookingToCancel) {
            cancelMutation.mutate(bookingToCancel.id);
          }
        }}
      />
    </div>
  );
}
