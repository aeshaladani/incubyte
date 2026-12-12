export function EventCardsSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading events"
      className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
    >
      {Array.from({ length: 6 }, (_, i) => (
        <div
          key={i}
          className="animate-pulse rounded-2xl border border-[#E5DFD3] bg-white p-5 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <div className="h-5 w-24 rounded-full bg-[#EFE9DC]" />
            <div className="h-4 w-16 rounded bg-[#EFE9DC]" />
          </div>
          <div className="mt-4 h-6 w-3/4 rounded bg-[#EFE9DC]" />
          <div className="mt-2 h-4 w-1/2 rounded bg-[#F5F0E6]" />
          <div className="mt-6 flex items-center justify-between border-t border-[#F0EAE0] pt-4">
            <div className="h-6 w-20 rounded bg-[#EFE9DC]" />
            <div className="h-9 w-24 rounded-xl bg-[#EFE9DC]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function BookingsListSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading bookings" className="space-y-4">
      {Array.from({ length: 3 }, (_, i) => (
        <div
          key={i}
          className="animate-pulse rounded-2xl border border-[#E5DFD3] bg-white p-5 shadow-xs"
        >
          <div className="flex justify-between">
            <div className="h-5 w-48 rounded bg-[#EFE9DC]" />
            <div className="h-5 w-24 rounded-full bg-[#EFE9DC]" />
          </div>
          <div className="mt-3 h-4 w-64 rounded bg-[#F5F0E6]" />
        </div>
      ))}
    </div>
  );
}
