import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus, ClipboardSignature } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { apiStoreIssueService } from '../services/apiStoreIssueService';
import { InventoryItemsTab } from './InventoryItemsTab';
import { StoreIssuesTab } from './StoreIssuesTab';

type InventoryTab = 'items' | 'issues';

export const InventoryList: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: InventoryTab = searchParams.get('tab') === 'issues' ? 'issues' : 'items';
  const [addItemRequest, setAddItemRequest] = useState(0);
  const [issueFormOpen, setIssueFormOpen] = useState(false);

  const { data: summary } = useQuery({
    queryKey: ['store-issues', 'summary'],
    queryFn: () => apiStoreIssueService.getSummary(),
  });
  const overdueCount = summary?.overdueIssues ?? 0;

  const handleTabChange = (value: string) => {
    setIssueFormOpen(false);
    setSearchParams(value === 'issues' ? { tab: 'issues' } : {}, { replace: true });
  };

  return (
    <Tabs value={tab} onValueChange={handleTabChange}>
      <div className="flex items-center justify-between gap-3">
        <TabsList>
          <TabsTrigger value="items">Items</TabsTrigger>
          <TabsTrigger value="issues" className="gap-2">
            Sign-out Register
            {overdueCount > 0 && (
              <span className="inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-destructive px-1.5 text-[10px] font-semibold leading-5 text-destructive-foreground tabular-nums">
                {overdueCount}
              </span>
            )}
          </TabsTrigger>
        </TabsList>
        {tab === 'items' ? (
          <Button onClick={() => setAddItemRequest((n) => n + 1)} className="bg-primary hover:bg-primary/90 shrink-0">
            <Plus className="mr-2 h-4 w-4" />
            <span className="hidden sm:inline">Add Item</span>
            <span className="sm:hidden">Add</span>
          </Button>
        ) : (
          <Button
            onClick={() => setIssueFormOpen(true)}
            disabled={issueFormOpen}
            className="bg-primary hover:bg-primary/90 shrink-0"
          >
            <ClipboardSignature className="mr-2 h-4 w-4" />
            <span className="hidden sm:inline">New Sign-out</span>
            <span className="sm:hidden">New</span>
          </Button>
        )}
      </div>

      <TabsContent value="items" className="mt-6">
        <InventoryItemsTab addRequest={addItemRequest} />
      </TabsContent>
      <TabsContent value="issues" className="mt-6">
        <StoreIssuesTab formOpen={issueFormOpen} onFormOpenChange={setIssueFormOpen} />
      </TabsContent>
    </Tabs>
  );
};
