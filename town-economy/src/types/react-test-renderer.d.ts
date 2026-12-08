/** The package ships no types; this is the little the tests use. */
declare module "react-test-renderer" {
  export function act(callback: () => void | Promise<void>): Promise<void>;
  export function create(element: import("react").ReactElement): { unmount(): void };
}
