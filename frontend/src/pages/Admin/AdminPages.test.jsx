// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";

// Ensure clean in-memory Storage on Node versions where jsdom localStorage is unavailable
function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (key) => (store.has(String(key)) ? store.get(String(key)) : null),
    setItem: (key, value) => store.set(String(key), String(value)),
    removeItem: (key) => store.delete(String(key)),
    clear: () => store.clear(),
  };
}

const mockLocalStorage = createMemoryStorage();
const mockSessionStorage = createMemoryStorage();

Object.defineProperty(window, "localStorage", { value: mockLocalStorage, configurable: true });
Object.defineProperty(window, "sessionStorage", { value: mockSessionStorage, configurable: true });
Object.defineProperty(window, "matchMedia", {
  writable: true,
  configurable: true,
  value: vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })),
});

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }) => <div data-testid="chart">{children}</div>,
  BarChart: ({ children }) => <div>{children}</div>,
  Bar: () => null,
  AreaChart: ({ children }) => <div>{children}</div>,
  Area: () => null,
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
}));

const bookingMocks = vi.hoisted(() => ({
  getBookingOverview: vi.fn(),
  getBookingsByMovie: vi.fn(),
  getBookingTrend: vi.fn(),
  getAllBookings: vi.fn(),
}));
vi.mock("../../services/bookingAdminService", () => bookingMocks);

const userMocks = vi.hoisted(() => ({
  getAllUsers: vi.fn(),
  getUserById: vi.fn(),
  blockUser: vi.fn(),
  unblockUser: vi.fn(),
}));
vi.mock("../../services/userAdminService", () => userMocks);

const voucherMocks = vi.hoisted(() => ({
  createVoucher: vi.fn(),
  updateVoucher: vi.fn(),
}));
vi.mock("../../services/voucherService", () => voucherMocks);

const movieAdminMocks = vi.hoisted(() => ({
  createAdminMovie: vi.fn(),
  updateAdminMovie: vi.fn(),
  getAdminMovieById: vi.fn(),
}));
vi.mock("../../services/movieAdminService", () => movieAdminMocks);

const genreMocks = vi.hoisted(() => ({
  getGenres: vi.fn(),
}));
vi.mock("../../services/genreService", () => genreMocks);

const uploadMocks = vi.hoisted(() => ({
  uploadImage: vi.fn(),
  uploadVideo: vi.fn(),
}));
vi.mock("../../services/uploadService", () => uploadMocks);

const feedbackMocks = vi.hoisted(() => ({
  confirmAction: vi.fn(),
  notify: vi.fn(),
}));
vi.mock("../../utils/feedback.js", () => feedbackMocks);

beforeEach(() => {
  mockLocalStorage.clear();
  mockSessionStorage.clear();
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe("Admin Frontend Critical & Logic Verification", () => {
  it("1. ProtectedRoute + AdminLayout blocks unauthenticated and CUSTOMER users before mounting child", async () => {
    const { default: ProtectedRoute } = await import("../../routes/ProtectedRoute.jsx");
    const { default: AdminLayout } = await import("../../components/layout/AdminLayout.jsx");

    const childEffectSpy = vi.fn();
    function SecretChild() {
      childEffectSpy();
      return <div>ADMIN_SECRET_CONTENT</div>;
    }

    // Unauthenticated -> /login
    render(
      <MemoryRouter initialEntries={["/admin"]}>
        <Routes>
          <Route path="/login" element={<div>LOGIN_PAGE</div>} />
          <Route path="/" element={<div>HOME_PAGE</div>} />
          <Route
            path="/admin"
            element={
              <ProtectedRoute requiredRole="ADMIN">
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<SecretChild />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText("LOGIN_PAGE")).toBeTruthy();
    expect(childEffectSpy).not.toHaveBeenCalled();
    cleanup();

    // Logged in as CUSTOMER -> /
    mockSessionStorage.setItem("token", "cust-token");
    mockSessionStorage.setItem("user", JSON.stringify({ role: "CUSTOMER", fullName: "Khach" }));

    render(
      <MemoryRouter initialEntries={["/admin"]}>
        <Routes>
          <Route path="/login" element={<div>LOGIN_PAGE</div>} />
          <Route path="/" element={<div>HOME_PAGE</div>} />
          <Route
            path="/admin"
            element={
              <ProtectedRoute requiredRole="ADMIN">
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<SecretChild />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText("HOME_PAGE")).toBeTruthy();
    expect(childEffectSpy).not.toHaveBeenCalled();
    cleanup();

    // Logged in as ADMIN -> renders AdminLayout & SecretChild
    mockSessionStorage.setItem("token", "admin-token");
    mockSessionStorage.setItem("user", JSON.stringify({ role: "ADMIN", fullName: "Quan Tri" }));

    render(
      <MemoryRouter initialEntries={["/admin"]}>
        <Routes>
          <Route path="/login" element={<div>LOGIN_PAGE</div>} />
          <Route
            path="/admin"
            element={
              <ProtectedRoute requiredRole="ADMIN">
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<SecretChild />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText("ADMIN_SECRET_CONTENT")).toBeTruthy();
    expect(childEffectSpy).toHaveBeenCalledTimes(1);
  });

  it("2. BookingManagementPage handles DD/MM/YYYY and ISO date filtering without crashing", async () => {
    const { default: BookingManagementPage } = await import("./BookingManagementPage.jsx");

    bookingMocks.getBookingOverview.mockResolvedValue({
      data: { totalTicketsSold: 3, totalRevenue: 300000, fillRate: 25.5 },
    });
    bookingMocks.getBookingsByMovie.mockResolvedValue({ data: [] });
    bookingMocks.getBookingTrend.mockResolvedValue({ data: [] });
    bookingMocks.getAllBookings.mockResolvedValue({
      data: [
        {
          bookingId: "b1",
          bookingCode: "CNF-01",
          customerName: "Nguyen A",
          customerEmail: "a@test.com",
          movieTitle: "Dune",
          cinemaName: "CineMax Q1",
          roomName: "P1",
          showtime: "19:00 - 21:15",
          showDate: "10/05/2026",
          ticketCount: 2,
          totalAmount: 200000,
          status: "CONFIRMED",
          createdAt: "2026-05-10T05:00:00.000Z",
          bookingDate: "10/05/2026 12:00",
          seatLabels: ["A1", "A2"],
        },
        {
          bookingId: "b2",
          bookingCode: "CNF-02",
          customerName: "Tran B",
          customerEmail: "b@test.com",
          movieTitle: "Mai",
          cinemaName: "CineMax Q1",
          roomName: "P2",
          showtime: "20:00 - 22:00",
          showDate: "25/05/2026",
          ticketCount: 1,
          totalAmount: 100000,
          status: "EXPIRED",
          // Legacy DD/MM/YYYY format without createdAt — previously threw RangeError!
          bookingDate: "25/05/2026 14:30",
          seatLabels: ["B3"],
        },
      ],
    });

    const { container } = render(
      <MemoryRouter initialEntries={["/admin/bookings"]}>
        <BookingManagementPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Nguyen A")).toBeTruthy();
      expect(screen.getByText("Tran B")).toBeTruthy();
    });

    // Apply fromDate & toDate filters -> must NOT crash and must keep Tran B
    const dateInputs = container.querySelectorAll('input[type="date"]');
    expect(dateInputs.length).toBe(2);
    fireEvent.change(dateInputs[0], { target: { value: "2026-05-20" } });
    fireEvent.change(dateInputs[1], { target: { value: "2026-05-30" } });

    await waitFor(() => {
      expect(screen.queryByText("Nguyen A")).toBeNull();
      expect(screen.getByText("Tran B")).toBeTruthy();
    });
  });

  it("3. CustomerManagementPage uses LOCKED status consistently and supports searching by phone", async () => {
    const { default: CustomerManagementPage } = await import(
      "./CustomerManagement/CustomerManagementPage.jsx"
    );

    userMocks.getAllUsers.mockResolvedValue({
      data: [
        {
          id: "u1",
          fullName: "Khach Mot",
          email: "one@test.com",
          phoneNumber: "0909888777",
          status: "ACTIVE",
          createdAt: "2026-05-01T00:00:00.000Z",
        },
        {
          id: "u2",
          fullName: "Khach Bi Khoa",
          email: "locked@test.com",
          phoneNumber: "0911222333",
          status: "LOCKED",
          createdAt: "2026-05-02T00:00:00.000Z",
        },
      ],
    });
    userMocks.blockUser.mockResolvedValue({});
    feedbackMocks.confirmAction.mockResolvedValue(true);

    const { container } = render(
      <MemoryRouter initialEntries={["/admin/users?search=0909888777"]}>
        <CustomerManagementPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Khach Mot")).toBeTruthy();
    });
    expect(screen.queryByText("Khach Bi Khoa")).toBeNull();

    // Lock user -> optimistic status becomes LOCKED ("Đang bị khóa") with .locked badge
    fireEvent.click(screen.getByTitle("Khóa tài khoản"));
    await waitFor(() => {
      expect(userMocks.blockUser).toHaveBeenCalledWith("u1");
      const badge = container.querySelector(".status-badge.locked");
      expect(badge).toBeTruthy();
      expect(badge.textContent).toContain("Đang bị khóa");
    });
  });

  it("4. VoucherFormModal converts UTC ISO to Vietnam +07:00 without shifting and safely handles object errors", async () => {
    const { default: VoucherFormModal } = await import(
      "../../components/voucher/VoucherFormModal.jsx"
    );

    voucherMocks.updateVoucher.mockRejectedValue({
      response: { data: { code: "ERR_TEST", detail: { nested: true } } },
    });

    const onClose = vi.fn();
    const onSuccess = vi.fn();

    const { container } = render(
      <VoucherFormModal
        voucher={{
          id: "v1",
          name: "Promo VN",
          code: "VN20",
          voucherType: "PERCENT_DISCOUNT",
          discountPercent: 20,
          startTime: "2026-06-01T01:00:00.000Z", // 08:00 VN
          endTime: "2026-06-30T16:59:00.000Z", // 23:59 VN
        }}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    const startInput = container.querySelector('input[name="startTime"]');
    const endInput = container.querySelector('input[name="endTime"]');
    expect(startInput.value).toBe("2026-06-01T08:00");
    expect(endInput.value).toBe("2026-06-30T23:59");

    // Submit form -> sends +07:00 and handles object error without crashing React
    fireEvent.click(screen.getByRole("button", { name: "Cập nhật" }));
    await waitFor(() => {
      expect(voucherMocks.updateVoucher).toHaveBeenCalledWith(
        "v1",
        expect.objectContaining({
          startTime: "2026-06-01T08:00+07:00",
          endTime: "2026-06-30T23:59+07:00",
        })
      );
      expect(screen.getByText("Có lỗi xảy ra")).toBeTruthy();
    });
  });

  it("5. FilterBar does not fire onFilterChange on initial mount with empty URL params", async () => {
    const { default: FilterBar } = await import("../../components/common/FilterBar.jsx");
    const onFilterChange = vi.fn();

    render(
      <MemoryRouter initialEntries={["/admin/showtimes"]}>
        <FilterBar
          onFilterChange={onFilterChange}
          showStatus
          statusOptions={[
            { value: "ALL", label: "Tất cả" },
            { value: "AVAILABLE", label: "Đang mở bán" },
          ]}
        />
      </MemoryRouter>
    );

    expect(onFilterChange).not.toHaveBeenCalled();

    // Changing status fires onFilterChange once
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "AVAILABLE" } });
    await waitFor(() => {
      expect(onFilterChange).toHaveBeenCalledWith(
        expect.objectContaining({ status: "AVAILABLE" })
      );
    });
  });

  it("6. MovieFormModal uploads poster image and trailer video from device without URL text inputs", async () => {
    const { default: MovieFormModal } = await import(
      "../../components/movie/MovieFormModal.jsx"
    );

    genreMocks.getGenres.mockResolvedValue({
      data: [{ id: "g1", name: "Hành động" }],
    });
    uploadMocks.uploadImage.mockResolvedValue({
      data: { url: "https://res.cloudinary.com/demo/image/upload/poster.jpg" },
    });
    uploadMocks.uploadVideo.mockResolvedValue({
      data: { url: "https://res.cloudinary.com/demo/video/upload/trailer.mp4" },
    });

    const { container } = render(
      <MovieFormModal movie={null} onClose={vi.fn()} onSuccess={vi.fn()} />
    );

    await waitFor(() => {
      expect(screen.getByText("Thêm phim mới")).toBeTruthy();
    });

    // No raw URL inputs for poster, banner, or trailer
    expect(container.querySelector('input[name="posterUrl"]')).toBeNull();
    expect(container.querySelector('input[name="bannerUrl"]')).toBeNull();
    expect(container.querySelector('input[name="trailerUrl"]')).toBeNull();

    // 3 file inputs: poster, banner, video trailer
    const fileInputs = container.querySelectorAll('input[type="file"]');
    expect(fileInputs.length).toBe(3);

    const posterFile = new File(["img"], "poster.png", { type: "image/png" });
    fireEvent.change(fileInputs[0], { target: { files: [posterFile] } });
    await waitFor(() => {
      expect(uploadMocks.uploadImage).toHaveBeenCalledWith(posterFile);
      expect(screen.getByText("poster.png")).toBeTruthy();
    });

    const videoFile = new File(["vid"], "trailer.mp4", { type: "video/mp4" });
    fireEvent.change(fileInputs[2], { target: { files: [videoFile] } });
    await waitFor(() => {
      expect(uploadMocks.uploadVideo).toHaveBeenCalledWith(videoFile, expect.any(Function));
      const videoEl = container.querySelector(".trailer-preview-wrap video");
      expect(videoEl).toBeTruthy();
      expect(videoEl.getAttribute("src")).toBe(
        "https://res.cloudinary.com/demo/video/upload/trailer.mp4"
      );
    });
  });
});
