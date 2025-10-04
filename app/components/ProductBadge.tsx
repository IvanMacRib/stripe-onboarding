interface ProductBadgeProps {
  product: string;
}

export default function ProductBadge({ product }: ProductBadgeProps) {
  return (
    <div className="flex items-center gap-2 px-4 py-2 bg-stripe-white border border-stripe-border rounded-lg">
      <span className="text-xs text-stripe-gray">Current product:</span>
      <span className="text-sm font-semibold text-stripe-blue">{product}</span>
    </div>
  );
}
