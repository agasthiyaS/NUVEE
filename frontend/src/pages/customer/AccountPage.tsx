import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { LogOut, MapPin, Package, Plus, Trash2 } from 'lucide-react';
import { useAuthStore } from '@/store/useAuthStore';
import { useCatalogStore } from '@/store/useCatalogStore';
import { useWishlistStore } from '@/store/useWishlistStore';
import {
  addAddressApi,
  cancelMyOrderApi,
  deleteAddressApi,
  fetchAddressesApi,
  fetchMyOrdersApi,
  updateProfileApi,
} from '@/services/orderService';
import { Address, Order, OrderStatus } from '@/types';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ProductCard } from '@/components/products/ProductCard';

const TRACKING_STEPS: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Delivered',
];

export function AccountPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') ?? 'orders';

  const { currentUser, authToken, logout, updateProfile } = useAuthStore();
  const { products, fetchPublicCatalog } = useCatalogStore();
  const { productIds: wishlistIds, syncWishlist } = useWishlistStore();

  const [orders, setOrders] = useState<Order[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [name, setName] = useState(currentUser?.name ?? '');
  const [phone, setPhone] = useState(currentUser?.phone ?? '');
  const [profileSaved, setProfileSaved] = useState(false);

  const [showAddressForm, setShowAddressForm] = useState(false);
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrState, setAddrState] = useState('');
  const [addrPostal, setAddrPostal] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!authToken || currentUser?.role !== 'customer') return;
    fetchMyOrdersApi(authToken).then(setOrders).catch(() => {});
    fetchAddressesApi(authToken).then(setAddresses).catch(() => {});
    void syncWishlist();
  }, [authToken, currentUser?.role]);

  if (!currentUser || !authToken) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="font-serif text-4xl text-cream">Client Account</h1>
        <p className="mt-3 text-sm text-cream/70">
          Sign in to access your orders, saved addresses, and private wishlist.
        </p>
        <Button asChild className="mt-8">
          <Link to="/login">Sign In</Link>
        </Button>
      </div>
    );
  }

  const wishlistedProducts = products.filter((p) => wishlistIds.includes(p.id));

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const updated = await updateProfileApi(authToken, { name, phone });
      updateProfile({ name: updated.name, phone: updated.phone ?? undefined });
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile.');
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addrStreet.trim() || !addrCity.trim()) return;
    setError('');
    try {
      const created = await addAddressApi(authToken, {
        label: addrLabel || 'Residence',
        full_name: currentUser.name,
        phone: currentUser.phone || '+1 (212) 555-0100',
        street: addrStreet,
        city: addrCity,
        state: addrState || 'NY',
        postal_code: addrPostal || '10001',
        country: 'United States',
        is_default: addresses.length === 0,
      });
      setAddresses((prev) => [...prev, created]);
      setAddrStreet('');
      setAddrCity('');
      setAddrState('');
      setAddrPostal('');
      setShowAddressForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save address.');
    }
  };

  const handleRemoveAddress = async (addressId: string) => {
    try {
      await deleteAddressApi(authToken, addressId);
      setAddresses((prev) => prev.filter((a) => a.id !== addressId));
    } catch {
      // ignore
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    setError('');
    try {
      const updated = await cancelMyOrderApi(authToken, orderId);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      void fetchPublicCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel order.');
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-12 sm:px-6 lg:px-10">
      <div className="flex flex-col justify-between gap-4 border-b border-cream/15 pb-8 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] uppercase tracking-[0.28em] text-cream/55">
            Client Concierge
          </p>
          <h1 className="mt-2 font-serif text-4xl font-normal text-cream">
            Welcome, {currentUser.name}
          </h1>
          <p className="mt-1 text-xs text-cream/60">{currentUser.email}</p>
        </div>

        <Button variant="outline" size="sm" onClick={handleLogout}>
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </Button>
      </div>

      {error && (
        <div className="mt-6 border border-red-400/40 bg-red-950/60 p-3 text-xs text-red-200">
          {error}
        </div>
      )}

      <Tabs defaultValue={initialTab} className="mt-8">
        <TabsList>
          <TabsTrigger value="orders">My Orders ({orders.length})</TabsTrigger>
          <TabsTrigger value="wishlist">
            Wishlist ({wishlistedProducts.length})
          </TabsTrigger>
          <TabsTrigger value="addresses">
            Saved Addresses ({addresses.length})
          </TabsTrigger>
          <TabsTrigger value="profile">Profile</TabsTrigger>
        </TabsList>

        {/* Orders & Tracking */}
        <TabsContent value="orders" className="space-y-6">
          {orders.length === 0 ? (
            <div className="border border-cream/15 bg-chocolate/40 p-12 text-center">
              <Package className="mx-auto h-8 w-8 text-cream/40" />
              <p className="mt-3 font-serif text-2xl text-cream">No Orders Yet</p>
              <Button asChild variant="outline" className="mt-5">
                <Link to="/shop">Explore Footwear</Link>
              </Button>
            </div>
          ) : (
            orders.map((order) => {
              const currentStepIdx = TRACKING_STEPS.indexOf(order.status);
              const canCancel =
                order.status === 'Pending' || order.status === 'Confirmed';

              return (
                <div
                  key={order.id}
                  className="border border-cream/20 bg-chocolate/50 p-6 space-y-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-cream/15 pb-4">
                    <div>
                      <p className="text-xs uppercase tracking-[0.18em] text-cream/60">
                        Order {order.orderNumber}
                      </p>
                      <p className="mt-1 text-xs text-cream/55">
                        Placed on {new Date(order.createdAt).toLocaleDateString()} ·
                        Tracking: {order.trackingCode ?? 'Pending'} · Payment:{' '}
                        {order.paymentStatus}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge
                        variant={
                          order.status === 'Cancelled'
                            ? 'destructive'
                            : order.status === 'Delivered'
                            ? 'success'
                            : 'secondary'
                        }
                      >
                        {order.status}
                      </Badge>
                      <span className="font-medium text-cream">
                        {formatCurrency(order.total)}
                      </span>
                      {canCancel && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleCancelOrder(order.id)}
                        >
                          Cancel Order
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Order Items */}
                  <div className="space-y-3">
                    {order.items.map((item, idx) => (
                      <div
                        key={`${order.id}-${idx}`}
                        className="flex items-center justify-between text-sm"
                      >
                        <span className="text-cream/85">
                          {item.productName} (Size {item.size}, {item.colorName}) ×{' '}
                          {item.quantity}
                        </span>
                        <span className="text-cream">
                          {formatCurrency(item.unitPrice * item.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Order Tracking Bar */}
                  {order.status !== 'Cancelled' && (
                    <div className="border-t border-cream/10 pt-4">
                      <p className="mb-3 text-[10px] uppercase tracking-[0.2em] text-cream/55">
                        Atelier Fulfillment Progress
                      </p>
                      <div className="grid grid-cols-5 gap-2">
                        {TRACKING_STEPS.map((step, idx) => {
                          const completed = idx <= currentStepIdx;
                          return (
                            <div key={step} className="space-y-1.5">
                              <div
                                className={`h-1 w-full ${
                                  completed ? 'bg-cream' : 'bg-cream/15'
                                }`}
                              />
                              <p
                                className={`text-[10px] uppercase tracking-wider ${
                                  completed ? 'text-cream' : 'text-cream/40'
                                }`}
                              >
                                {step}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </TabsContent>

        {/* Wishlist */}
        <TabsContent value="wishlist">
          {wishlistedProducts.length === 0 ? (
            <div className="border border-cream/15 bg-chocolate/40 p-12 text-center">
              <p className="font-serif text-2xl text-cream">
                Your Wishlist is Empty
              </p>
              <Button asChild variant="outline" className="mt-5">
                <Link to="/shop">Browse Silhouettes</Link>
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
              {wishlistedProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </TabsContent>

        {/* Saved Addresses */}
        <TabsContent value="addresses" className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl text-cream">Saved Addresses</h2>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowAddressForm(!showAddressForm)}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Address
            </Button>
          </div>

          {showAddressForm && (
            <form
              onSubmit={handleAddAddress}
              className="grid grid-cols-1 gap-4 border border-cream/20 bg-chocolate/60 p-6 sm:grid-cols-2"
            >
              <div className="space-y-2">
                <Label>Label</Label>
                <Input
                  value={addrLabel}
                  onChange={(e) => setAddrLabel(e.target.value)}
                  placeholder="Home / Studio"
                />
              </div>
              <div className="space-y-2">
                <Label>Street Address</Label>
                <Input
                  required
                  value={addrStreet}
                  onChange={(e) => setAddrStreet(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>City</Label>
                <Input
                  required
                  value={addrCity}
                  onChange={(e) => setAddrCity(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>State</Label>
                  <Input
                    value={addrState}
                    onChange={(e) => setAddrState(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Postal Code</Label>
                  <Input
                    value={addrPostal}
                    onChange={(e) => setAddrPostal(e.target.value)}
                  />
                </div>
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" size="sm">
                  Save Address
                </Button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {addresses.map((addr) => (
              <div
                key={addr.id}
                className="flex items-start justify-between border border-cream/20 bg-chocolate/40 p-5"
              >
                <div className="space-y-1 text-sm">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 text-cream/65" />
                    <span className="font-medium uppercase tracking-wider text-xs text-cream">
                      {addr.label}
                    </span>
                    {addr.isDefault && <Badge variant="outline">Default</Badge>}
                  </div>
                  <p className="text-cream/85">{addr.street}</p>
                  <p className="text-cream/65">
                    {addr.city}, {addr.state} {addr.postalCode}
                  </p>
                  <p className="text-cream/55">{addr.country}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveAddress(addr.id)}
                  className="text-cream/45 hover:text-cream"
                  aria-label="Remove address"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </TabsContent>

        {/* Profile */}
        <TabsContent value="profile">
          <form
            onSubmit={handleSaveProfile}
            className="max-w-lg space-y-5 border border-cream/20 bg-chocolate/50 p-6"
          >
            <h2 className="font-serif text-2xl text-cream">Profile Details</h2>
            <div className="space-y-2">
              <Label>Full Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Email Address</Label>
              <Input value={currentUser.email} disabled />
            </div>
            <div className="space-y-2">
              <Label>Phone Number</Label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="flex items-center gap-4">
              <Button type="submit">Save Changes</Button>
              {profileSaved && (
                <span className="text-xs text-emerald-300">Profile updated.</span>
              )}
            </div>
          </form>
        </TabsContent>
      </Tabs>
    </div>
  );
}
