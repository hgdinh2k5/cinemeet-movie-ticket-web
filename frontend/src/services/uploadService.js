import api from "../api/axiosConfig";

export const uploadImage = (file) => {
  const formData = new FormData();
  formData.append("file", file);
  return api.post("/upload", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
};

export const uploadVideo = (file, onProgress) => {
  const formData = new FormData();
  formData.append("file", file);
  return api.post("/upload/video", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
    timeout: 5 * 60 * 1000,
    onUploadProgress: (progressEvent) => {
      if (onProgress && progressEvent.total) {
        const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
        onProgress(percent);
      }
    },
  });
};
