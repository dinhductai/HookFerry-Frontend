import { createContext, useContext } from "react";

/** Where the Shell mounts Management, such as "/management", for links between its screens. */
export const BasePathContext = createContext("/management");

export function useBasePath(): string {
  return useContext(BasePathContext);
}
