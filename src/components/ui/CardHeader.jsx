export function CardHeader({ icon, title, subtitle, badge }) {
  return (
    <div className="mb-4">
      <h2 className="text-xl font-semibold text-slate-800 dark:text-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {icon && <span className="text-2xl">{icon}</span>}
          {title}
        </div>
        {badge && (
          <span className="text-sm font-normal px-3 py-1 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-full">
            {badge}
          </span>
        )}
      </h2>
      {subtitle && <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{subtitle}</p>}
    </div>
  );
}
