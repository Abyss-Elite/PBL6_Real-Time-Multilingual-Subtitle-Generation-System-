"use client";

import { useSyncExternalStore } from "react";
import type { User } from "./types";

const USER_UPDATED_EVENT = "userUpdated";

let currentUser: User | null = null;
let initialized = false;

function loadUser(): User | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const storedUser = localStorage.getItem("user");

    return storedUser
      ? (JSON.parse(storedUser) as User)
      : null;
  } catch {
    return null;
  }
}

function getCurrentUser(): User | null {
  if (!initialized && typeof window !== "undefined") {
    currentUser = loadUser();
    initialized = true;
  }

  return currentUser;
}

function subscribe(callback: () => void) {
  function handleUserUpdated(event: Event) {
    const updatedUser = (
      event as CustomEvent<User>
    ).detail;

    currentUser = updatedUser;

    callback();
  }

  window.addEventListener(
    USER_UPDATED_EVENT,
    handleUserUpdated,
  );

  function handleAuthSessionChanged() {
    currentUser = loadUser();
    initialized = true;
    callback();
  }

  window.addEventListener(
    "authSessionChanged",
    handleAuthSessionChanged,
  );

  function handleStorageChange(event: StorageEvent) {
    if (event.key === "user") {
      currentUser = loadUser();
      initialized = true;
      callback();
    }
  }

  window.addEventListener("storage", handleStorageChange);

  return () => {
    window.removeEventListener(
      USER_UPDATED_EVENT,
      handleUserUpdated,
    );
    window.removeEventListener(
      "authSessionChanged",
      handleAuthSessionChanged,
    );
    window.removeEventListener("storage", handleStorageChange);
  };
}

export function saveCurrentUser(user: User) {
  console.log("Saving user:", user);

  // Cập nhật store dùng chung trước
  currentUser = user;
  initialized = true;

  // Sau đó cập nhật localStorage
  localStorage.setItem(
    "user",
    JSON.stringify(user),
  );

  console.log(
    "User saved in localStorage:",
    localStorage.getItem("user"),
  );

  // Thông báo tất cả component
  window.dispatchEvent(
    new CustomEvent<User>(USER_UPDATED_EVENT, {
      detail: user,
    }),
  );
}

export function useCurrentUser() {
  return useSyncExternalStore(
    subscribe,
    getCurrentUser,
    () => null,
  );
}