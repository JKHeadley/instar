# Slow connections no longer end as network errors

Many internet services can be reached at two addresses, an older kind (IPv4) and a newer kind (IPv6). Node, the program Instar runs on, tries the first address and moves to the second when the first has not answered within a quarter of a second.

That goes wrong on a machine that cannot use the newer kind. The first address was about to answer, Node leaves it, the second address does not work, and the request fails. The network was fine, only slower than a quarter of a second.

On one Mac this made many readings of account usage fail on a slow morning. The accounts were then shown as "could not be checked" although nothing was wrong with them.

Instar now lets Node wait up to two seconds for an address. Messages to Telegram already had a longer wait of their own.

What gets worse: if a service's first address is really dead and stays silent, reaching the second one takes two seconds instead of a quarter of a second. The few requests that allow themselves two seconds or less then fail. An address that refuses at once is still left at once.
