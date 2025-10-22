

export default function SuperAdminAuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="dark flex min-h-screen items-center justify-center bg-background p-4 sm:p-8">
      {children}
    </div>
  );
}
