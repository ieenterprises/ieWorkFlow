import Image from 'next/image';
import { cn } from '@/lib/utils';

interface IELogoProps {
  className?: string;
}

export function IELogo({ className }: IELogoProps) {
  return (
    <div className={cn("relative rounded-full overflow-hidden", className)} data-ai-logo-container>
      <Image
        src="https://raw.githubusercontent.com/ieenterprises/logo/main/Company%20Logo%203.png"
        alt="ieWorkFlow Logo"
        fill
        style={{ objectFit: 'contain' }}
        data-ai-hint="company logo"
        unoptimized={true}
      />
    </div>
  );
}
