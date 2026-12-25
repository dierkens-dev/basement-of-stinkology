import { vi } from "vitest";

export const getServerSession = vi.fn();
export const NuxtAuthHandler = <T>(config: T) => config;
