// @vitest-environment jsdom
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import EditProfilePage from "./EditProfilePage";
import ProfileAddressMap from "./ProfileAddressMap";
import { geocodeProfileAddress, updateProfile } from "../../services/customerService";
vi.mock("../../services/customerService", () => ({
  getProfileGeocodingConfiguration: vi.fn(async () => ({ data: { available: true } })), geocodeProfileAddress: vi.fn(), updateProfile: vi.fn(), updateAvatar: vi.fn(),
}));
vi.mock("../../services/genreService", () => ({ getGenres: vi.fn(async () => ({ data: [] })) }));
vi.mock("sub-vn", () => ({ getProvinces: () => [], getDistrictsByProvinceCode: () => [], getWardsByDistrictCode: () => [] }));
beforeEach(() => { vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} }); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks(); });
describe("Profile saves and address request lifecycle", () => {
  it("keeps form edits and does not close on a failed save", async () => {
    updateProfile.mockRejectedValue({ response: { data: { message: "Lỗi lưu test" } } });
    const onSave = vi.fn();
    render(<EditProfilePage data={{ fullName: "A", profileCard: {} }} onSave={onSave} />);
    fireEvent.change(screen.getByLabelText(/Tên hiển thị/), { target: { value: "Tên mới" } });
    fireEvent.click(screen.getByTestId("profile-save"));
    await screen.findByText("Lỗi lưu test");
    expect(screen.getByLabelText(/Tên hiển thị/).value).toBe("Tên mới");
    expect(onSave).not.toHaveBeenCalled();
  });
  it("ignores a stale geocoder result after address input changes", async () => {
    let complete;
    geocodeProfileAddress.mockImplementation(() => new Promise((resolve) => { complete = resolve; }));
    const onResolution = vi.fn();
    const view = render(<ProfileAddressMap address={{ address: "Old" }} onResolution={onResolution} />);
    await waitFor(() => expect(screen.getByTestId("profile-address-geocode").disabled).toBe(false));
    fireEvent.click(screen.getByTestId("profile-address-geocode"));
    view.rerender(<ProfileAddressMap address={{ address: "New" }} onResolution={onResolution} />);
    complete({ data: { candidates: [{ id: "old", formattedAddress: "Old result" }] } });
    await waitFor(() => expect(screen.queryByText("Old result")).toBeNull());
    expect(screen.queryByTestId("profile-map-confirm")).toBeNull();
  });
  it("does not carry an old confirmation token into an edited address", async () => {
    geocodeProfileAddress.mockResolvedValue({ data: { candidates: [{ id: "place", formattedAddress: "Map result",
      precision: "address", preview: { latitude: 10, longitude: 106 }, resolutionToken: "server-token" }] } });
    const onResolution = vi.fn();
    const view = render(<ProfileAddressMap address={{ address: "Old" }} onResolution={onResolution} />);
    await waitFor(() => expect(screen.getByTestId("profile-address-geocode").disabled).toBe(false));
    fireEvent.click(screen.getByTestId("profile-address-geocode"));
    fireEvent.click(await screen.findByTestId("profile-map-candidate-0"));
    fireEvent.click(screen.getByTestId("profile-map-confirm"));
    expect(onResolution.mock.calls.at(-1)[0].token).toBe("server-token");
    view.rerender(<ProfileAddressMap address={{ address: "New" }} onResolution={onResolution} />);
    expect(screen.queryByTestId("profile-map-confirm")).toBeNull();
  });
});
