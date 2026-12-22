"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  addLine,
  cartCount,
  parseCart,
  removeLine,
  setLineQuantity,
  type CartLine,
} from "@/lib/cart/cart";

const STORAGE_KEY = "teachypeasy.carrito.v1";

type CartContextValue = {
  lines: CartLine[];
  ready: boolean;
  count: number;
  add: (productId: string, quantity?: number) => void;
  setQuantity: (productId: string, quantity: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);

  // Se lee después del montaje para evitar diferencias de hidratación.
  useEffect(() => {
    try {
      setLines(parseCart(window.localStorage.getItem(STORAGE_KEY)));
    } catch {
      setLines([]);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
    } catch {
      // Almacenamiento no disponible: el carrito sigue en memoria.
    }
  }, [lines, ready]);

  const add = useCallback((productId: string, quantity = 1) => {
    setLines((prev) => addLine(prev, productId, quantity));
  }, []);

  const setQuantity = useCallback((productId: string, quantity: number) => {
    setLines((prev) => setLineQuantity(prev, productId, quantity));
  }, []);

  const remove = useCallback((productId: string) => {
    setLines((prev) => removeLine(prev, productId));
  }, []);

  const clear = useCallback(() => setLines([]), []);

  const value = useMemo<CartContextValue>(
    () => ({ lines, ready, count: cartCount(lines), add, setQuantity, remove, clear }),
    [lines, ready, add, setQuantity, remove, clear],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart debe usarse dentro de CartProvider");
  return context;
}
