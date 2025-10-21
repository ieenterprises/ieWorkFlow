
"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CheckCircle, Copy, ExternalLink, ArrowLeft } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';

export default function PdfViewerPage() {
    const [pdfUrl, setPdfUrl] = useState<string | null>(null);
    const [returnPath, setReturnPath] = useState('/dashboard');
    const [isLoading, setIsLoading] = useState(true);
    const router = useRouter();
    const { toast } = useToast();

    useEffect(() => {
        // This effect runs only once on the client when the component mounts.
        const url = sessionStorage.getItem('pdfUrl');
        const path = sessionStorage.getItem('returnPath');

        if (url) {
            setPdfUrl(url);
            sessionStorage.removeItem('pdfUrl');
        }
        if (path) {
            setReturnPath(path);
            sessionStorage.removeItem('returnPath');
        }
        setIsLoading(false);
    }, []); // Empty dependency array ensures this runs only once.

    useEffect(() => {
        // This effect handles redirection logic after the initial loading is complete.
        if (!isLoading && !pdfUrl) {
            // If loading is finished and there's still no PDF URL,
            // it means the page was accessed directly. Redirect to a safe place.
            router.push('/dashboard');
        }
    }, [isLoading, pdfUrl, router]);

    const handleCopy = () => {
        if (pdfUrl) {
            navigator.clipboard.writeText(pdfUrl);
            toast({
                title: "Link Copied!",
                description: "The PDF link has been copied to your clipboard.",
            });
        }
    };

    if (isLoading || !pdfUrl) {
        return (
            <div className="flex items-center justify-center h-screen">
                <p>Loading PDF link...</p>
            </div>
        );
    }

    return (
        <div className="flex items-center justify-center min-h-screen bg-secondary/50 p-4">
            <Card className="w-full max-w-lg text-center">
                <CardHeader>
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-100 text-green-600">
                        <CheckCircle className="h-8 w-8" />
                    </div>
                    <CardTitle className="mt-4 text-2xl">File Generated Successfully!</CardTitle>
                    <CardDescription>
                        Your document is ready. You can now open it, copy the link, or share it.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="space-y-2 text-left">
                        <Label htmlFor="pdf-link">Shareable Link</Label>
                        <div className="flex items-center gap-2">
                            <Input id="pdf-link" value={pdfUrl} readOnly className="flex-1" />
                            <Button variant="outline" size="icon" onClick={handleCopy}>
                                <Copy className="h-4 w-4" />
                            </Button>
                        </div>
                    </div>
                    <Button asChild size="lg" className="w-full">
                        <a href={pdfUrl} target="_blank" rel="noopener noreferrer">
                            <ExternalLink className="mr-2 h-5 w-5" />
                            Open File in New Tab
                        </a>
                    </Button>
                </CardContent>
                <CardFooter>
                    <Button variant="ghost" className="w-full" asChild>
                        <Link href={returnPath}>
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Back
                        </Link>
                    </Button>
                </CardFooter>
            </Card>
        </div>
    );
}
