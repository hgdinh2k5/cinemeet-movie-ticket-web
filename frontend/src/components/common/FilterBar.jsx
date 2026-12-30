import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import "./FilterBar.css";

const formatLocalDate = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const addDays = (base, offset) => {
  const next = new Date(base);
  next.setDate(next.getDate() + offset);
  return next;
};

export default function FilterBar({
  onFilterChange,
  onReset,
  cinemas = [],
  showCinema = false,
  statusOptions = [],
  showStatus = false,
  showDateRange = true,
  searchPlaceholder = "Tìm kiếm...",
}) {
  const [searchParams, setSearchParams] = useSearchParams();

  const [searchInput, setSearchInput] = useState(() => searchParams.get("search") || "");
  const [debouncedSearch, setDebouncedSearch] = useState(() => searchParams.get("search") || "");

  const cinemaId = searchParams.get("cinemaId") || "ALL";
  const status = searchParams.get("status") || "ALL";
  const fromDate = searchParams.get("fromDate") || "";
  const toDate = searchParams.get("toDate") || "";

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    if (debouncedSearch.trim()) next.set("search", debouncedSearch.trim());
    else next.delete("search");
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true });
    }
  }, [debouncedSearch, searchParams, setSearchParams]);

  const hasMountedRef = useRef(false);

  useEffect(() => {
    const hasActiveParams = Boolean(
      debouncedSearch.trim() ||
        cinemaId !== "ALL" ||
        status !== "ALL" ||
        fromDate ||
        toDate
    );
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      if (!hasActiveParams) return;
    }
    onFilterChange?.({
      search: debouncedSearch.trim(),
      cinemaId,
      status,
      fromDate,
      toDate,
    });
  }, [debouncedSearch, cinemaId, status, fromDate, toDate, onFilterChange]);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === "ALL") next.delete(key);
    else next.set(key, value);
    setSearchParams(next, { replace: true });
  };

  const applyQuickRange = (daysCount) => {
    const today = new Date();
    const start = formatLocalDate(today);
    const end = formatLocalDate(addDays(today, daysCount));
    const next = new URLSearchParams(searchParams);
    next.set("fromDate", start);
    next.set("toDate", end);
    setSearchParams(next, { replace: true });
  };

  const handleReset = () => {
    const hadParams =
      Boolean(debouncedSearch.trim()) ||
      cinemaId !== "ALL" ||
      status !== "ALL" ||
      Boolean(fromDate) ||
      Boolean(toDate);
    setSearchInput("");
    setDebouncedSearch("");
    setSearchParams(new URLSearchParams(), { replace: true });
    onReset?.();
    if (!hadParams) {
      onFilterChange?.({
        search: "",
        cinemaId: "ALL",
        status: "ALL",
        fromDate: "",
        toDate: "",
      });
    }
  };

  return (
    <div className="shared-filter-bar">
      <div className="shared-filter-row">
        <input
          type="text"
          className="shared-filter-input"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder={searchPlaceholder}
        />

        {showCinema && (
          <select
            className="shared-filter-select"
            value={cinemaId}
            onChange={(e) => updateParam("cinemaId", e.target.value)}
          >
            <option value="ALL">Tất cả rạp</option>
            {cinemas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}

        {showStatus && (
          <select
            className="shared-filter-select"
            value={status}
            onChange={(e) => updateParam("status", e.target.value)}
          >
            {statusOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        )}

        {showDateRange && (
          <div className="shared-filter-dates">
            <label>
              <span>Từ ngày</span>
              <input
                type="date"
                className="shared-filter-date"
                value={fromDate}
                onChange={(e) => updateParam("fromDate", e.target.value)}
              />
            </label>
            <label>
              <span>Tới ngày</span>
              <input
                type="date"
                className="shared-filter-date"
                value={toDate}
                onChange={(e) => updateParam("toDate", e.target.value)}
              />
            </label>
          </div>
        )}

        <button type="button" className="shared-filter-reset" onClick={handleReset}>
          Đặt lại
        </button>
      </div>

      {showDateRange && (
        <div className="shared-filter-presets">
          <button type="button" onClick={() => applyQuickRange(0)}>
            Hôm nay
          </button>
          <button type="button" onClick={() => applyQuickRange(2)}>
            3 ngày tới
          </button>
          <button type="button" onClick={() => applyQuickRange(6)}>
            Tuần này
          </button>
        </div>
      )}
    </div>
  );
}
