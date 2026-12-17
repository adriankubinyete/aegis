import { createContext, useContext } from "react";

/** Reads the signed-in person again: the menu shows the name and the picture they just changed. */
export const MeChanged = createContext<() => void>(() => {});
export const useMeChanged = () => useContext(MeChanged);
