#!/usr/bin/env python3
"""Black-box checks against a running app with the README flag and segments configured. No third-party Python packages."""
import json, os, urllib.request, urllib.error, http.cookiejar
base=os.environ.get('BASE_URL','http://127.0.0.1:8080')
jar=http.cookiejar.CookieJar(); client=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
def call(method,path,data=None,status=200):
    req=urllib.request.Request(base+path,data=None if data is None else json.dumps(data).encode(),method=method,headers={'Content-Type':'application/json'})
    try:
        with client.open(req) as r: code,body=r.status,r.read()
    except urllib.error.HTTPError as e: code,body=e.code,e.read()
    assert code==status,(method,path,code,body)
    return json.loads(body)
def eligible(expected):
    body=call('GET','/bookings/booking-a'); assert body['canUploadInvoice'] is expected,body
call('GET','/bookings/booking-a',status=401)
call('POST','/session',{'userId':'unknown'},401)
call('POST','/session',{'userId':'staff-a'})
eligible(False)
call('POST','/bookings/booking-a/invoice',{},403)
call('PUT','/bookings/booking-a/consignee',{'consigneeId':'consignee-a'})
eligible(True)
call('POST','/bookings/booking-a/invoice',{})
# Previous positive response cannot authorize upload after branch changes.
call('PUT','/session/branch',{'branchId':'branch-b'})
eligible(False)
call('POST','/bookings/booking-a/invoice',{'canUploadInvoice':True,'gstin':'reg-opaque-a'},403)
call('PUT','/session/branch',{'branchId':'branch-a'})
call('PUT','/bookings/booking-a/consignee',{'consigneeId':'consignee-b'})
eligible(False)
call('POST','/bookings/booking-a/invoice',{},403)
call('PUT','/session/branch',{'branchId':'branch-b'})
eligible(False)
call('PUT','/session/branch',{'branchId':'branch-a'})
call('PUT','/bookings/booking-a/consignee',{'consigneeId':None})
eligible(False)
call('PUT','/bookings/booking-a/consignee',{'consigneeId':'unknown','gstin':'reg-opaque-a'},400)
call('PUT','/session/branch',{'branchId':'unknown'},403)
# Assigned staff branch still cannot access a booking outside that branch.
call('PUT','/session/branch',{'branchId':'branch-c'})
call('GET','/bookings/booking-a',status=403)
call('POST','/bookings/booking-a/invoice',{},403)
call('PUT','/session/branch',{'branchId':'branch-a'})
call('GET','/bookings/missing',status=404)
call('GET','/bookings/booking-b',status=403)
call('POST','/session',{'userId':'staff-b'})
call('PUT','/session/branch',{'branchId':'branch-a'},403)
call('GET','/bookings/booking-a',status=403)
call('GET','/bookings/booking-b')
call('PUT','/bookings/booking-b/consignee',{'consigneeId':'consignee-a'})
call('POST','/bookings/booking-b/invoice',{},403)
call('POST','/session',{'userId':'staff-a'})
eligible(False)  # re-login resets old selection
print('PASS: HTTP eligibility matrix, stale-decision rejection, identity/branch/booking authorization, and selection reset')
