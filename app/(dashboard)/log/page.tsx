import { LogInteractionForm } from "@/components/LogInteractionForm";

export default function LogInteractionPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Log new interaction</h1>
      <LogInteractionForm />
    </div>
  );
}
