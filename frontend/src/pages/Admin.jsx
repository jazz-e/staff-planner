import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/AppShell";
import { PeopleTab } from "@/components/admin/PeopleTab";
import { SitesTab } from "@/components/admin/SitesTab";
import { SettingsTab } from "@/components/admin/SettingsTab";

export default function Admin() {
  return (
    <div>
      <PageHeader title="Administration" subtitle="Staff, roles, sites, coverage numbers and AM/PM settings" />
      <Tabs defaultValue="people">
        <TabsList className="mb-4 h-11">
          <TabsTrigger value="people" className="h-9" data-testid="admin-tab-people">Staff & roles</TabsTrigger>
          <TabsTrigger value="sites" className="h-9" data-testid="admin-tab-sites">Sites</TabsTrigger>
          <TabsTrigger value="settings" className="h-9" data-testid="admin-tab-settings">AM/PM settings</TabsTrigger>
        </TabsList>
        <TabsContent value="people"><PeopleTab /></TabsContent>
        <TabsContent value="sites"><SitesTab /></TabsContent>
        <TabsContent value="settings"><SettingsTab /></TabsContent>
      </Tabs>
    </div>
  );
}
